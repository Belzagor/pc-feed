// api/status.js
import { readFile, access, stat } from 'fs/promises';
import { join } from 'path';
import { constants } from 'fs';

export default async function handler(req, res) {
  try {
    const filePath = join('/tmp', 'daily-file.txt');
    const metaPath = join('/tmp', 'daily-file-meta.json');
    
    const status = {
      timestamp: new Date().toISOString(),
      file: {
        exists: false,
        size: null,
        lastModified: null
      },
      metadata: null
    };
    
    // Check if main file exists
    try {
      await access(filePath, constants.F_OK);
      status.file.exists = true;
      
      const stats = await stat(filePath);
      status.file.size = stats.size;
      status.file.lastModified = stats.mtime.toISOString();
    } catch (e) {
      // File doesn't exist
    }
    
    // Read metadata if available
    try {
      const metaContent = await readFile(metaPath, 'utf8');
      status.metadata = JSON.parse(metaContent);
    } catch (e) {
      // Metadata not available
    }
    
    // Calculate time since last generation
    if (status.metadata?.generated) {
      const lastGen = new Date(status.metadata.generated);
      const now = new Date();
      const hoursSince = Math.round((now - lastGen) / (1000 * 60 * 60) * 10) / 10;
      status.hoursSinceGeneration = hoursSince;
    }
    
    res.json(status);
    
  } catch (error) {
    console.error('Error checking status:', error);
    res.status(500).json({ 
      error: 'Unable to check status',
      details: error.message 
    });
  }
}