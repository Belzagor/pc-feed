export default async function handler(req, res) {
  const SHOPIFY_SHOP = process.env.SHOPIFY_SHOP;
  const SHOPIFY_ACCESS_TOKEN = process.env.SHOPIFY_ACCESS_TOKEN;

  try {
    let allProducts = [];
    let nextPageUrl = `https://${SHOPIFY_SHOP}/admin/api/2024-01/products.json?limit=250`;
    let pageCount = 0;
    const maxPages = 10; // Check first 2,500 products

    while (nextPageUrl && pageCount < maxPages) {
      const response = await fetch(nextPageUrl, {
        headers: {
          'X-Shopify-Access-Token': SHOPIFY_ACCESS_TOKEN,
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      allProducts = allProducts.concat(data.products);
      pageCount++;
      
      const linkHeader = response.headers.get('Link');
      nextPageUrl = null;
      if (linkHeader) {
        const nextMatch = linkHeader.match(/<([^>]+)>;\s*rel="next"/);
        if (nextMatch) nextPageUrl = nextMatch[1];
      }
    }

    // Get unique vendors
    const vendors = {};
    allProducts.forEach(product => {
      const vendor = product.vendor || '(blank)';
      if (!vendors[vendor]) vendors[vendor] = 0;
      vendors[vendor]++;
    });

    let output = `Total products checked: ${allProducts.length}\n\n`;
    output += 'All Vendors:\n\n';
    
    Object.keys(vendors).sort().forEach(vendor => {
      output += `"${vendor}": ${vendors[vendor]} products\n`;
    });

    res.setHeader('Content-Type', 'text/plain');
    res.status(200).send(output);

  } catch (error) {
    res.status(500).send('Error: ' + error.message);
  }
}