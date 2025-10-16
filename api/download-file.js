// api/download-file.js
import { readFile, access } from 'fs/promises';
import { join } from 'path';
import { constants } from 'fs';

export default async function handler(req, res) {
  try {
    const filePath = join('/tmp', 'daily-file.txt');
    const metaPath = join('/tmp', 'daily-file-meta.json');
    
    // Check if file exists
    await access(filePath, constants.F_OK);
    
    // Read the file content
    const fileContent = await readFile(filePath, 'utf8');
    
    // Read metadata if available
    let metadata = null;
    try {
      const metaContent = await readFile(metaPath, 'utf8');
      metadata = JSON.parse(metaContent);
    } catch (metaError) {
      // Metadata not available, that's ok
    }
    
    // Set appropriate headers
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="daily-file.txt"');
    
    // Add metadata headers if available
    if (metadata) {
      res.setHeader('X-Generated-At', metadata.generated);
      res.setHeader('X-File-Size', metadata.size.toString());
    }
    
    console.log('File served successfully', metadata ? `(${metadata.size} bytes)` : '');
    res.send(fileContent);

  } catch (error) {
    console.error('Error reading file:', error.code, error.message);
    
    // Check if it's a file not found error
    if (error.code === 'ENOENT') {
      // File doesn't exist - generate a fallback or return helpful error
      try {
        const fallbackContent = await generateFallbackContent();
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('X-Fallback', 'true');
        console.log('Serving fallback content');
        res.send(fallbackContent);
      } catch (fallbackError) {
        res.status(404).json({ 
          error: 'Daily file not available yet',
          message: 'The daily file has not been generated. Please try again later.',
          nextGeneration: 'Files are generated daily at 6 AM UTC'
        });
      }
    } else {
      // Other file system error
      res.status(500).json({ 
        error: 'Unable to read file',
        message: 'There was an error accessing the daily file.'
      });
    }
  }
}

// Simple fallback content if the main file isn't available
async function generateFallbackContent() {
  const now = new Date();
  return [
    '# Fallback Daily File',
    `# Generated on-demand at: ${now.toISOString()}`,
    '',
    'The pre-generated daily file is not available at this time.',
    'This is a fallback response.',
    '',
    `Current timestamp: ${now.toLocaleString()}`,
    '',
    '# This file will be replaced with the actual daily file once generated.'
  ].join('\n');
}