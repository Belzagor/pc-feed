// api/feed.js - Updated with caching
import { readFile, access } from 'fs/promises';
import { join } from 'path';
import { constants } from 'fs';

export default async function handler(req, res) {
  try {
    // Try to serve cached file first (for speed)
    const cachedFilePath = join('/tmp', 'product-feed.txt');
    
    try {
      await access(cachedFilePath, constants.F_OK);
      const cachedContent = await readFile(cachedFilePath, 'utf8');
      
      // Check if cache is recent (optional - serve even if old)
      console.log('Serving cached feed file');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="product-feed.txt"');
      res.setHeader('X-Cache', 'HIT');
      return res.status(200).send(cachedContent);
      
    } catch (cacheError) {
      // Cache doesn't exist, fall back to live generation
      console.log('Cache miss, generating feed live');
    }
    
    // Fallback: Generate feed live (your original logic)
    const feedContent = await generateShopifyFeed(req);
    
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="product-feed.txt"');
    res.setHeader('X-Cache', 'MISS');
    res.status(200).send(feedContent);

  } catch (error) {
    console.error('Error in feed handler:', error);
    res.status(500).send('Error generating feed: ' + error.message);
  }
}

// Your original Shopify feed generation logic (extracted to a function)
async function generateShopifyFeed(req) {
  const SHOPIFY_SHOP = process.env.SHOPIFY_SHOP;
  const SHOPIFY_ACCESS_TOKEN = process.env.SHOPIFY_ACCESS_TOKEN;

  if (!SHOPIFY_SHOP || !SHOPIFY_ACCESS_TOKEN) {
    throw new Error('Missing environment variables');
  }

  // Use cursor-based pagination - fetch all products with projector vendors
  const maxPages = parseInt(req.query.maxPages) || 50; // Default: fetch up to 50 pages = 12,500 products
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

    // Check for next page using Link header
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
    
    // Filter: only include projector vendors
    const projectorVendors = ['AWOL Vision', 'Barco', 'BenQ', 'Elite', 'Epson', 'Hisense', 
                              'JVC', 'LG Electronics', 'NEC', 'Optoma', 'Panasonic', 
                              'Sharp', 'Sony', 'Viewsonic', 'Vivitek', 'Christie'];
    if (!projectorVendors.includes(product.vendor)) return;
    
    // Additional filter: must have 'PC' tag
    if (!product.tags || !product.tags.split(',').map(t => t.trim()).includes('PC')) return;
    
    const variant = product.variants[0];
    const shopDomain = SHOPIFY_SHOP.replace('.myshopify.com', '.com');
    
    // Dynamic comment with vendor name
    const vendor = product.vendor || '';
    const comment = `Shop our holiday sale and save! Free shipping, 30 day no-hassle guarantee and FREE lifetime tech support from projector experts. Fully Authorized ${vendor} dealer, since 1999.`;
    
    // Determine if call = Y (when price is 1)
    const price = variant.price || '0';
    const call = (price === '1' || price === '1.00') ? 'Y' : 'N';
    
    const row = [
      vendor,
      product.title || '',
      variant.sku || '',
      price,
      call,
      'Y', // follow_map - default
      `https://${shopDomain}/products/${product.handle}`,
      'N', // refurbed - default
      'N', // demo_unit - default
      comment,
      '0.16', // bid - default
      'Y', // auto_bid - default
    ];

    feedContent += row.join(DELIMITER) + '\n';
  });

  return feedContent;
}