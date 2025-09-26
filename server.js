const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3001;
const DATA_FILE = path.join('canvas_data', 'canvas-data.json');
const PATIENT_DATA_FILE = path.join('canvas_data', 'patient-data.json');
const SOURCE_DATA_FILE = path.join('canvas_data', 'source-data.json');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.'));

// Read file content from path
function readFileContent(filePath) {
    try {
        if (fs.existsSync(filePath)) {
            const content = fs.readFileSync(filePath, 'utf8');
            // Don't trim to preserve newlines and formatting
            return content;
        }
    } catch (error) {
        console.error(`Error reading file ${filePath}:`, error);
    }
    return null;
}

// Load content from path for boxes that have a path key
function loadBoxContentFromPath(box) {
    if (box.path && typeof box.path === 'string') {
        const content = readFileContent(box.path);
        if (content) {
            box.content = content;
            console.log(`Loaded content from path for box ${box.id}: ${box.path}`);
        }
    }
    return box;
}

// Process connections after all data merging is complete
function processConnectionsAfterMerge(canvasData) {
    console.log('Processing connections after data merge...');
    
    // Get all valid box IDs
    const validBoxIds = new Set(canvasData.boxes.keys());
    console.log('Valid box IDs:', Array.from(validBoxIds));
    
    // Filter out invalid connections
    const validConnections = [];
    const invalidConnections = [];
    
    canvasData.connections.forEach((connection, connectionId) => {
        const fromBoxExists = validBoxIds.has(connection.from.boxId);
        const toBoxExists = validBoxIds.has(connection.to.boxId);
        
        if (fromBoxExists && toBoxExists) {
            validConnections.push(connection);
            console.log(`✓ Valid connection: ${connectionId} (${connection.from.boxId} -> ${connection.to.boxId})`);
        } else {
            invalidConnections.push(connection);
            console.log(`✗ Invalid connection: ${connectionId} (${connection.from.boxId} -> ${connection.to.boxId})`);
            if (!fromBoxExists) console.log(`  - From box '${connection.from.boxId}' not found`);
            if (!toBoxExists) console.log(`  - To box '${connection.to.boxId}' not found`);
        }
    });
    
    // Update connections with only valid ones
    canvasData.connections = new Map(validConnections.map(conn => [conn.id, conn]));
    
    console.log(`Connection processing complete: ${validConnections.length} valid, ${invalidConnections.length} invalid`);
    
    return canvasData;
}

// Merge external data sources into canvas data
function mergeExternalData(canvasData) {
    try {
        // Merge patient data
        if (fs.existsSync(PATIENT_DATA_FILE)) {
            const patientData = JSON.parse(fs.readFileSync(PATIENT_DATA_FILE, 'utf8'));
            console.log('Merging patient data into canvas data...');
            
            if (patientData.boxes) {
                patientData.boxes.forEach(patientBox => {
                    if (!canvasData.boxes.has(patientBox.id)) {
                        canvasData.boxes.set(patientBox.id, patientBox);
                        console.log(`Added patient box: ${patientBox.id}`);
                    }
                });
            }
            
            if (patientData.connections) {
                patientData.connections.forEach(patientConn => {
                    if (!canvasData.connections.has(patientConn.id)) {
                        canvasData.connections.set(patientConn.id, patientConn);
                        console.log(`Added patient connection: ${patientConn.id}`);
                    }
                });
            }
        }
        
        // Merge source data
        if (fs.existsSync(SOURCE_DATA_FILE)) {
            const sourceData = JSON.parse(fs.readFileSync(SOURCE_DATA_FILE, 'utf8'));
            console.log('Merging source data into canvas data...');
            
            if (sourceData.boxes) {
                sourceData.boxes.forEach(sourceBox => {
                    if (!canvasData.boxes.has(sourceBox.id)) {
                        canvasData.boxes.set(sourceBox.id, sourceBox);
                        console.log(`Added source box: ${sourceBox.id}`);
                    }
                });
            }
            
            if (sourceData.connections) {
                sourceData.connections.forEach(sourceConn => {
                    if (!canvasData.connections.has(sourceConn.id)) {
                        canvasData.connections.set(sourceConn.id, sourceConn);
                        console.log(`Added source connection: ${sourceConn.id}`);
                    }
                });
            }
        }
    } catch (error) {
        console.error('Error merging external data:', error);
    }
    
    return canvasData;
}

// Load canvas state from JSON file
function loadCanvasData() {
    try {
        // Ensure canvas_data directory exists
        const canvasDataDir = path.dirname(DATA_FILE);
        if (!fs.existsSync(canvasDataDir)) {
            fs.mkdirSync(canvasDataDir, { recursive: true });
            console.log('Created canvas_data directory');
        }
        
        let canvasData = {
            boxes: new Map(),
            connections: new Map(),
            viewport: { zoom: 1, panX: 0, panY: 0 },
            activeBox: null
        };
        
        if (fs.existsSync(DATA_FILE)) {
            const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
            canvasData = {
                boxes: new Map(data.boxes.map(box => {
                    // Load content from path if path key exists
                    const boxWithContent = loadBoxContentFromPath(box);
                    return [boxWithContent.id, boxWithContent];
                })),
                connections: new Map(data.connections.map(conn => [conn.id, conn])),
                viewport: data.viewport || { zoom: 1, panX: 0, panY: 0 },
                activeBox: data.activeBox || null
            };
        }
        
        // Merge external data sources
        canvasData = mergeExternalData(canvasData);
        
        // Process connections after all data is merged
        canvasData = processConnectionsAfterMerge(canvasData);
        
        return canvasData;
    } catch (error) {
        console.error('Error loading canvas data:', error);
        return {
            boxes: new Map(),
            connections: new Map(),
            viewport: { zoom: 1, panX: 0, panY: 0 }
        };
    }
}

// Save canvas state to JSON file
function saveCanvasData() {
    try {
        // Ensure canvas_data directory exists
        const canvasDataDir = path.dirname(DATA_FILE);
        if (!fs.existsSync(canvasDataDir)) {
            fs.mkdirSync(canvasDataDir, { recursive: true });
            console.log('Created canvas_data directory');
        }
        
        const data = {
            boxes: Array.from(canvasState.boxes.values()),
            connections: Array.from(canvasState.connections.values()),
            viewport: canvasState.viewport,
            activeBox: canvasState.activeBox
        };
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        console.log('Canvas data saved to', DATA_FILE);
    } catch (error) {
        console.error('Error saving canvas data:', error);
    }
}

// Initialize canvas state
let canvasState = loadCanvasData();

// API Routes
// Store active connections for real-time updates
const activeConnections = new Set();

// SSE endpoint for real-time updates
app.get('/api/events', (req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Cache-Control'
    });

    const connectionId = Date.now();
    activeConnections.add({ id: connectionId, res });

    req.on('close', () => {
        activeConnections.delete({ id: connectionId, res });
    });

    // Send initial connection message
    res.write(`data: ${JSON.stringify({ type: 'connected', id: connectionId })}\n\n`);
});

// Function to broadcast to all connected clients
function broadcastToClients(data) {
    const message = `data: ${JSON.stringify(data)}\n\n`;
    activeConnections.forEach(connection => {
        try {
            connection.res.write(message);
        } catch (error) {
            console.error('Error sending to client:', error);
            activeConnections.delete(connection);
        }
    });
}

app.post('/api/focus-item', (req, res) => {
    const { itemId } = req.body;
    
    if (!itemId) {
        return res.status(400).json({ 
            success: false, 
            message: 'Item ID is required' 
        });
    }
    
    // Check if item exists
    const boxExists = canvasState.boxes.has(itemId);
    
    if (!boxExists) {
        return res.status(404).json({ 
            success: false, 
            message: `Item with ID "${itemId}" not found` 
        });
    }
    
    // Get box data for focus
    const boxData = canvasState.boxes.get(itemId);
    
    // Set this box as active
    canvasState.activeBox = itemId;
    saveCanvasData(); // Save the active box state
    
    // Broadcast focus event to all connected clients with complete box data
    broadcastToClients({
        type: 'focus-item',
        itemId: itemId,
        boxData: boxData, // Return the complete box object
        activeBox: itemId
    });
    
    // Return success response with complete box data
    res.json({ 
        success: true, 
        message: `Focusing on item: ${itemId}`,
        itemId: itemId,
        box: boxData, // Return the complete box object
        activeBox: itemId
    });
});

// Function to find empty spot in an area with proper spacing
function findEmptySpotInArea(area, existingBoxes) {
    const { x: areaX, y: areaY, width: areaWidth, height: areaHeight } = area;
    const boxWidth = 300; // Default box width
    const boxHeight = 200; // Default box height
    const padding = 50; // Padding between boxes
    
    // Create grid of possible positions with padding
    const cols = Math.floor((areaWidth - boxWidth) / (boxWidth + padding)) + 1;
    const rows = Math.floor((areaHeight - boxHeight) / (boxHeight + padding)) + 1;
    
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const x = areaX + col * (boxWidth + padding) + padding;
            const y = areaY + row * (boxHeight + padding) + padding;
            
            // Check if this position is empty (with padding)
            const isOccupied = Array.from(existingBoxes.values()).some(box => {
                const boxLeft = box.x - padding/2;
                const boxTop = box.y - padding/2;
                const boxRight = box.x + 300 + padding/2;
                const boxBottom = box.y + 200 + padding/2;
                
                const newBoxLeft = x - padding/2;
                const newBoxTop = y - padding/2;
                const newBoxRight = x + boxWidth + padding/2;
                const newBoxBottom = y + boxHeight + padding/2;
                
                // Check for overlap with padding
                return !(newBoxRight <= boxLeft || newBoxLeft >= boxRight || newBoxBottom <= boxTop || newBoxTop >= boxBottom);
            });
            
            if (!isOccupied) {
                return { x, y };
            }
        }
    }
    
    // If no empty spot found, try to find any available space
    for (let attempts = 0; attempts < 100; attempts++) {
        const x = areaX + Math.random() * (areaWidth - boxWidth);
        const y = areaY + Math.random() * (areaHeight - boxHeight);
        
        const isOccupied = Array.from(existingBoxes.values()).some(box => {
            const boxLeft = box.x - padding/2;
            const boxTop = box.y - padding/2;
            const boxRight = box.x + 300 + padding/2;
            const boxBottom = box.y + 200 + padding/2;
            
            const newBoxLeft = x - padding/2;
            const newBoxTop = y - padding/2;
            const newBoxRight = x + boxWidth + padding/2;
            const newBoxBottom = y + boxHeight + padding/2;
            
            return !(newBoxRight <= boxLeft || newBoxLeft >= boxRight || newBoxBottom <= boxTop || newBoxTop >= boxBottom);
        });
        
        if (!isOccupied) {
            return { x, y };
        }
    }
    
    // Last resort: place at area edge
    return {
        x: areaX + padding,
        y: areaY + padding
    };
}

// Load zone configuration from JSON file
let zoneConfig = null;

function loadZoneConfig() {
    try {
        const configPath = path.join('canvas_data', 'zone-config.json');
        if (fs.existsSync(configPath)) {
            const configData = fs.readFileSync(configPath, 'utf8');
            zoneConfig = JSON.parse(configData);
            console.log('Zone configuration loaded successfully');
        } else {
            console.log('Zone config file not found, using default configuration');
            // Fallback to default configuration
            zoneConfig = {
                zones: [
                    { name: 'system-zone', x: 0, y: 0, width: 2000, height: 500 },
                    { name: 'patient-zone', x: 0, y: 500, width: 2000, height: 600 },
                    { name: 'diagnostic-zone', x: 0, y: 1100, width: 2000, height: 500 },
                    { name: 'patient-action-zone', x: 1200, y: 500, width: 800, height: 600 },
                    { name: 'planning-zone', x: 0, y: 500, width: 800, height: 600 }
                ]
            };
        }
    } catch (error) {
        console.error('Error loading zone configuration:', error);
        zoneConfig = null;
    }
}

// Function to get area definition
function getAreaDefinition(areaName) {
    // Load zone config if not already loaded
    if (!zoneConfig) {
        loadZoneConfig();
    }
    
    // Check custom zones first
    if (zoneConfig && zoneConfig.zones) {
        const customZone = zoneConfig.zones.find(zone => zone.name === areaName);
        if (customZone) {
            return {
                x: customZone.x,
                y: customZone.y,
                width: customZone.width,
                height: customZone.height
            };
        }
    }
    
    // Legacy areas for backward compatibility
    const legacyAreas = {
        'top-left': { x: 0, y: 0, width: 800, height: 600 },
        'top-right': { x: 800, y: 0, width: 800, height: 600 },
        'bottom-left': { x: 0, y: 600, width: 800, height: 600 },
        'bottom-right': { x: 800, y: 600, width: 800, height: 600 },
        'center': { x: 400, y: 300, width: 800, height: 600 },
        'left': { x: 0, y: 0, width: 600, height: 1200 },
        'right': { x: 1200, y: 0, width: 600, height: 1200 },
        'top': { x: 0, y: 0, width: 1600, height: 400 },
        'bottom': { x: 0, y: 800, width: 1600, height: 400 },
        'patient-area': { x: 0, y: 0, width: 600, height: 400 },
        'analytics-area': { x: 600, y: 0, width: 600, height: 400 },
        'source-area': { x: 0, y: 400, width: 600, height: 400 },
        'workflow-area': { x: 600, y: 400, width: 600, height: 400 }
    };
    
    return legacyAreas[areaName] || null;
}

app.post('/api/add-box', (req, res) => {
    const { 
        x, y, title, content, color, 
        items, chart, lottie, path,
        customId, area, areaX, areaY, areaWidth, areaHeight
    } = req.body;
    
    // Generate box ID (use custom ID if provided, otherwise timestamp)
    const boxId = customId || `${Date.now()}`;
    
    // Check if custom ID already exists
    if (customId && canvasState.boxes.has(customId)) {
        return res.status(400).json({
            success: false,
            message: `Box with ID "${customId}" already exists`
        });
    }
    
    let finalX = x;
    let finalY = y;
    
    // If area is specified, find empty spot in that area
    if (area || (areaX !== undefined && areaY !== undefined)) {
        let areaDefinition;
        
        if (area) {
            // Use predefined area
            areaDefinition = getAreaDefinition(area);
            if (!areaDefinition) {
                return res.status(400).json({
                    success: false,
                    message: `Unknown area: ${area}. Available areas: system-zone, patient-zone, diagnostic-zone, patient-action-zone, planning-zone, top-left, top-right, bottom-left, bottom-right, center, left, right, top, bottom, patient-area, analytics-area, source-area, workflow-area`
                });
            }
        } else {
            // Use custom area coordinates
            areaDefinition = {
                x: areaX,
                y: areaY,
                width: areaWidth || 600,
                height: areaHeight || 400
            };
        }
        
        // Find empty spot in the area
        const emptySpot = findEmptySpotInArea(areaDefinition, canvasState.boxes);
        finalX = emptySpot.x;
        finalY = emptySpot.y;
    }
    
    const boxData = {
        id: boxId,
        x: finalX || 100,
        y: finalY || 100,
        title: title || `Box ${boxId}`,
        content: content || `This is box ${boxId}`,
        color: color || '#FAFAFA',
        items: items || [],
        chart: chart || null,
        lottie: lottie || null,
        path: path || null
    };
    
    canvasState.boxes.set(boxId, boxData);
    saveCanvasData(); // Save to JSON file
    
    // Broadcast new box to all connected clients
    broadcastToClients({
        type: 'box-added',
        boxId: boxId,
        box: boxData
    });
    
    res.json({
        success: true,
        message: `Box "${boxId}" created successfully`,
        boxId: boxId,
        box: boxData,
        area: area || 'custom',
        position: { x: finalX, y: finalY }
    });
});

app.get('/api/boxes', (req, res) => {
    const boxes = Array.from(canvasState.boxes.values());
    res.json({ boxes });
});

app.delete('/api/boxes/:id', (req, res) => {
    const { id } = req.params;
    
    if (canvasState.boxes.has(id)) {
        // Remove all connections involving this box
        canvasState.connections.forEach((connection, connectionId) => {
            if (connection.from.boxId === id || connection.to.boxId === id) {
                canvasState.connections.delete(connectionId);
            }
        });
        
        canvasState.boxes.delete(id);
        saveCanvasData(); // Save to JSON file
        res.json({ success: true, message: `Box ${id} deleted` });
    } else {
        res.status(404).json({ 
            success: false, 
            message: `Box ${id} not found` 
        });
    }
});

// Connection management endpoints
app.post('/api/create-connection', (req, res) => {
    const { fromBoxId, fromSide, toBoxId, toSide } = req.body;
    
    if (!fromBoxId || !toBoxId || !fromSide || !toSide) {
        return res.status(400).json({ 
            success: false, 
            message: 'All connection parameters are required' 
        });
    }
    
    // Check if both boxes exist
    if (!canvasState.boxes.has(fromBoxId) || !canvasState.boxes.has(toBoxId)) {
        return res.status(404).json({ 
            success: false, 
            message: 'One or both boxes not found' 
        });
    }
    
    // Check if connection already exists
    const existingConnection = Array.from(canvasState.connections.values()).find(conn => 
        conn.from.boxId === fromBoxId && conn.to.boxId === toBoxId
    );
    
    if (existingConnection) {
        return res.status(400).json({ 
            success: false, 
            message: 'Connection already exists between these boxes' 
        });
    }
    
    const connectionId = `conn-${Date.now()}`;
    const connection = {
        id: connectionId,
        from: { boxId: fromBoxId, side: fromSide },
        to: { boxId: toBoxId, side: toSide }
    };
    
    canvasState.connections.set(connectionId, connection);
    saveCanvasData(); // Save to JSON file
    
    res.json({
        success: true,
        connectionId: connectionId,
        connection: connection
    });
});

app.get('/api/connections', (req, res) => {
    const connections = Array.from(canvasState.connections.values());
    res.json({ connections });
});

// Get complete canvas data
app.get('/api/canvas-data', (req, res) => {
    const data = {
        boxes: Array.from(canvasState.boxes.values()),
        connections: Array.from(canvasState.connections.values()),
        viewport: canvasState.viewport,
        activeBox: canvasState.activeBox
    };
    res.json(data);
});

// Save canvas data manually
app.post('/api/save-data', (req, res) => {
    saveCanvasData();
    res.json({ success: true, message: 'Canvas data saved successfully' });
});

// Merge external data into canvas data
app.post('/api/merge-external-data', (req, res) => {
    try {
        // Reload and merge all external data
        canvasState = mergeExternalData(canvasState);
        
        // Process connections after merging
        canvasState = processConnectionsAfterMerge(canvasState);
        
        saveCanvasData();
        
        const patientBoxes = Array.from(canvasState.boxes.values()).filter(box => 
            box.id.startsWith('cat-') || box.id.includes('patient')
        );
        
        const sourceBoxes = Array.from(canvasState.boxes.values()).filter(box => 
            box.id.includes('-source')
        );
        
        res.json({ 
            success: true, 
            message: 'External data merged successfully',
            patientBoxes: patientBoxes.length,
            sourceBoxes: sourceBoxes.length,
            totalBoxes: canvasState.boxes.size,
            validConnections: canvasState.connections.size
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Error merging external data',
            error: error.message 
        });
    }
});

// Get external data status
app.get('/api/external-data-status', (req, res) => {
    try {
        const patientBoxes = Array.from(canvasState.boxes.values()).filter(box => 
            box.id.startsWith('cat-') || box.id.includes('patient')
        );
        
        const sourceBoxes = Array.from(canvasState.boxes.values()).filter(box => 
            box.id.includes('-source')
        );
        
        res.json({
            success: true,
            patientBoxes: patientBoxes.length,
            sourceBoxes: sourceBoxes.length,
            totalBoxes: canvasState.boxes.size,
            patientDataExists: fs.existsSync(PATIENT_DATA_FILE),
            sourceDataExists: fs.existsSync(SOURCE_DATA_FILE)
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Error checking external data status',
            error: error.message 
        });
    }
});

// Refresh box content from path
app.post('/api/refresh-box-content/:id', (req, res) => {
    const { id } = req.params;
    
    if (canvasState.boxes.has(id)) {
        const box = canvasState.boxes.get(id);
        const updatedBox = loadBoxContentFromPath(box);
        canvasState.boxes.set(id, updatedBox);
        saveCanvasData();
        
        res.json({ 
            success: true, 
            message: `Content refreshed for box ${id}`,
            content: updatedBox.content
        });
    } else {
        res.status(404).json({ 
            success: false, 
            message: `Box ${id} not found` 
        });
    }
});

// Refresh all box content from paths
app.post('/api/refresh-all-content', (req, res) => {
    try {
        let refreshedCount = 0;
        const boxesWithPaths = [];
        
        canvasState.boxes.forEach((box, id) => {
            if (box.path) {
                const updatedBox = loadBoxContentFromPath(box);
                canvasState.boxes.set(id, updatedBox);
                refreshedCount++;
                boxesWithPaths.push({
                    id: id,
                    path: box.path,
                    contentLength: updatedBox.content ? updatedBox.content.length : 0
                });
            }
        });
        
        saveCanvasData();
        
        res.json({ 
            success: true, 
            message: `Refreshed content for ${refreshedCount} boxes`,
            refreshedCount: refreshedCount,
            boxesWithPaths: boxesWithPaths
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Error refreshing box content',
            error: error.message 
        });
    }
});

app.delete('/api/connections/:id', (req, res) => {
    const { id } = req.params;
    
    if (canvasState.connections.has(id)) {
        canvasState.connections.delete(id);
        saveCanvasData(); // Save to JSON file
        res.json({ success: true, message: `Connection ${id} deleted` });
    } else {
        res.status(404).json({ 
            success: false, 
            message: `Connection ${id} not found` 
        });
    }
});

// Serve the main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Test endpoint for Lottie file
app.get('/api/test-lottie', (req, res) => {
    try {
        const lottiePath = path.join('canvas_data', 'lottie_gem.json');
        if (fs.existsSync(lottiePath)) {
            const lottieData = JSON.parse(fs.readFileSync(lottiePath, 'utf8'));
            res.json({
                success: true,
                message: 'Lottie file found and readable',
                path: lottiePath,
                size: lottieData ? Object.keys(lottieData).length : 0
            });
        } else {
            res.json({
                success: false,
                message: 'Lottie file not found',
                path: lottiePath
            });
        }
    } catch (error) {
        res.json({
            success: false,
            message: 'Error reading Lottie file',
            error: error.message
        });
    }
});

app.get('/api/zones', (req, res) => {
    try {
        // Load zone config if not already loaded
        if (!zoneConfig) {
            loadZoneConfig();
        }
        
        if (zoneConfig) {
            res.json({
                success: true,
                zones: zoneConfig.zones,
                settings: zoneConfig.settings
            });
        } else {
            res.status(500).json({
                success: false,
                message: 'Failed to load zone configuration'
            });
        }
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error loading zone configuration',
            error: error.message
        });
    }
});

app.get('/api/patient-data', (req, res) => {
    try {
        const patientDataPath = path.join('canvas_data', 'patient-data.json');
        if (fs.existsSync(patientDataPath)) {
            const patientData = JSON.parse(fs.readFileSync(patientDataPath, 'utf8'));
            res.json({
                success: true,
                data: patientData,
                message: 'Patient data loaded successfully'
            });
        } else {
            res.status(404).json({
                success: false,
                message: 'Patient data file not found'
            });
        }
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Error loading patient data',
            error: error.message
        });
    }
});

// Get active box
app.get('/api/active-box', (req, res) => {
    res.json({
        success: true,
        activeBox: canvasState.activeBox,
        message: canvasState.activeBox ? `Active box: ${canvasState.activeBox}` : 'No active box'
    });
});

app.listen(PORT, () => {
    console.log(`Canvas Board server running on http://localhost:${PORT}`);
    console.log('Available endpoints:');
    console.log('  POST /api/focus-item - Focus on a specific item');
    console.log('  POST /api/add-box - Add a new box');
    console.log('  GET /api/boxes - Get all boxes');
    console.log('  DELETE /api/boxes/:id - Delete a box');
    console.log('  POST /api/create-connection - Create connection between boxes');
    console.log('  GET /api/connections - Get all connections');
    console.log('  DELETE /api/connections/:id - Delete a connection');
    console.log('  GET /api/test-lottie - Test Lottie file accessibility');
    console.log('  GET /api/zones - Get zone configuration');
    console.log('  GET /api/patient-data - Get patient data');
    console.log('  GET /api/active-box - Get current active box');
});
