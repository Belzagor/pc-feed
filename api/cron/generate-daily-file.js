// api/cron/generate-daily-file.js
import { writeFile } from 'fs/promises';
import { join } from 'path';

export default async function handler(req, res) {
  // Verify this is actually a cron request (optional security)
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    console.log('Starting daily file generation...');
    
    // Your expensive file generation logic here
    const fileContent = await generateFileContent();
    
    // Store in /tmp (available across function invocations for a while)
    const filePath = join('/tmp', 'daily-file.txt');
    await writeFile(filePath, fileContent, 'utf8');
    
    // Store metadata for debugging/monitoring
    const metaPath = join('/tmp', 'daily-file-meta.json');
    const metadata = {
      generated: new Date().toISOString(),
      size: fileContent.length,
      lines: fileContent.split('\n').length
    };
    await writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf8');

    console.log(`File generated: ${metadata.size} bytes, ${metadata.lines} lines`);
    
    res.status(200).json({ 
      success: true, 
      timestamp: metadata.generated,
      size: metadata.size,
      lines: metadata.lines
    });

  } catch (error) {
    console.error('Error generating daily file:', error);
    res.status(500).json({ 
      error: 'Failed to generate file',
      details: error.message 
    });
  }
}

// Replace this with your actual file generation logic
async function generateFileContent() {
  console.log('Generating file content...');
  
  // Simulate your expensive operation here
  // This is where you'd put your actual data processing logic
  const data = [];
  
  // Example: Generate timestamped data
  const now = new Date();
  data.push(`# Daily Report Generated: ${now.toISOString()}`);
  data.push(`# Generated at: ${now.toLocaleString()}`);
  data.push(''); // Empty line
  
  // Your actual data generation logic goes here
  for (let i = 0; i < 1000; i++) {
    const timestamp = new Date(now.getTime() + i * 1000).toISOString();
    data.push(`Entry ${i + 1}: Data point at ${timestamp}`);
  }
  
  data.push(''); // Empty line
  data.push(`# End of report - Total entries: ${data.length - 3}`);
  
  return data.join('\n');
}