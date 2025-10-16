// api/generate-feed.js
import { writeFile } from 'fs/promises';
import { join } from 'path';

export default async function handler(req, res) {
  // Simple auth check
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    console.log('Starting feed generation...');
    
    // Generate the feed using same logic as your main feed
    const feedContent = await generateShopifyFeed();
    
    // Store in /tmp
    const filePath = join('/tmp', 'product-feed.txt');
    await writeFile(filePath, feedContent, 'utf8');
    
    // Store metadata
    const metaPath = join('/tmp', 'feed-meta.json');
    const metadata = {
      generated: new Date().toISOString(),
      size: feedContent.length,
      lines: feedContent.split('\n').length - 1 // Subtract header
    };
    await writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf8');

    console.log(`Feed cached: ${metadata.size} bytes, ${metadata.lines} products`);
    
    res.status(200).json({ 
      success: true, 
      cached: true,
      timestamp: metadata.generated,
      size: metadata.size,
      products: metadata.lines
    });

  } catch (error) {
    console.error('Error generating feed:', error);
    res.status(500).json({ 
      error: 'Failed to generate feed',
      details: error.message 
    });
  }
}

// Copy of your Shopify logic
async function generateShopifyFeed() {
  const SHOPIFY_SHOP = process.env.SHOPIFY_SHOP;
  const SHOPIFY_ACCESS_TOKEN = process.env.SHOPIFY_ACCESS_TOKEN;

  if (!SHOPIFY_SHOP || !SHOPIFY_ACCESS_TOKEN) {
    throw new Error('Missing Shopify environment variables');
  }

  const maxPages = 50;
  let allProducts = [];
  let nextPageUrl = `https://${SHOPIFY_SHOP}/admin/api/2024-01/products.json?limit=250`;
  let pageCount = 0;

  while (nextPageUrl && pageCount < maxPages) {
    const response = await fetch(nextPageUrl, {
      headers: {
        'X-Shopify-Access-Token': SHOPIFY_ACCESS_TOKEN,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Shopify API error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    
    if (data.products && data.products.length > 0) {
      allProducts = allProducts.concat(data.products);
      pageCount++;
    }

    const linkHeader = response.headers.get('Link');
    nextPageUrl = null;
    
    if (linkHeader) {
      const nextMatch = linkHeader.match(/<([^>]+)>;\s*rel="next"/);
      if (nextMatch) {
        nextPageUrl = nextMatch[1];
      }
    }
  }

  // Generate pipe-delimited feed
  const DELIMITER = '|';
  let feedContent = 'mfg_name' + DELIMITER + 'part_model' + DELIMITER + 'mfg_sku' + DELIMITER + 'price' + DELIMITER + 
                    'call' + DELIMITER + 'follow_map' + DELIMITER + 'dealer_url' + DELIMITER + 'refurbed' + DELIMITER + 
                    'demo_unit' + DELIMITER + 'comment' + DELIMITER + 'bid' + DELIMITER + 'auto_bid\n';

  allProducts.forEach(product => {
    if (!product.variants || product.variants.length === 0) return;
    
    const projectorVendors = ['AWOL Vision', 'Barco', 'BenQ', 'Elite', 'Epson', 'Hisense', 
                              'JVC', 'LG Electronics', 'NEC', 'Optoma', 'Panasonic', 
                              'Sharp', 'Sony', 'Viewsonic', 'Vivitek', 'Christie'];
    if (!projectorVendors.includes(product.vendor)) return;
    
    if (!product.tags || !product.tags.split(',').map(t => t.trim()).includes('PC')) return;
    
    const variant = product.variants[0];
    const shopDomain = SHOPIFY_SHOP.replace('.myshopify.com', '.com');
    const vendor = product.vendor || '';
    const comment = `Shop our holiday sale and save! Free shipping, 30 day no-hassle guarantee and FREE lifetime tech support from projector experts. Fully Authorized ${vendor} dealer, since 1999.`;
    const price = variant.price || '0';
    const call = (price === '1' || price === '1.00') ? 'Y' : 'N';
    
    const row = [
      vendor,
      product.title || '',
      variant.sku || '',
      price,
      call,
      'Y',
      `https://${shopDomain}/products/${product.handle}`,
      'N',
      'N', 
      comment,
      '0.16',
      'Y',
    ];

    feedContent += row.join(DELIMITER) + '\n';
  });

  return feedContent;
}