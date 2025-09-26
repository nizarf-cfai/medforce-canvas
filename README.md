# Canvas Board - Miro-like Interface

A modern, interactive canvas board similar to Miro with draggable boxes, viewport controls, and zoom functionality.

## Features

- 🎯 **Draggable Boxes**: Create and move boxes around the canvas
- 🔍 **Zoom Controls**: Zoom in/out with mouse wheel or buttons
- 🎯 **Focus Navigation**: Focus on specific items by ID
- 📱 **Responsive Design**: Works on desktop and mobile devices
- 🎨 **Modern UI**: Clean, professional interface
- 🚀 **API Integration**: POST request support for external navigation

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start the server:**
   ```bash
   npm start
   ```

3. **Open your browser:**
   Navigate to `http://localhost:3001`

## Usage

### Basic Interactions

- **Add Box**: Click the "Add Box" button to create a new box
- **Drag Boxes**: Click and drag any box to move it around
- **Zoom**: Use mouse wheel or zoom buttons to zoom in/out
- **Pan**: Click and drag on empty canvas to pan around
- **Focus Item**: Enter a box ID and click "Focus Item" to center and zoom to that box

### API Endpoints

#### Focus on an Item
```javascript
// POST /api/focus-item
fetch('/api/focus-item', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ itemId: 'box-1' })
})
```

#### Add a New Box
```javascript
// POST /api/add-box
fetch('/api/add-box', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ 
    x: 200, 
    y: 300, 
    title: 'My Box', 
    content: 'Box content here' 
  })
})
```

#### Get All Boxes
```javascript
// GET /api/boxes
fetch('/api/boxes')
  .then(response => response.json())
  .then(data => console.log(data.boxes))
```

#### Delete a Box
```javascript
// DELETE /api/boxes/:id
fetch('/api/boxes/1', { method: 'DELETE' })
```

#### Get Complete Canvas Data
```javascript
// GET /api/canvas-data
fetch('/api/canvas-data')
  .then(response => response.json())
  .then(data => console.log(data))
```

#### Save Canvas Data
```javascript
// POST /api/save-data
fetch('/api/save-data', { method: 'POST' })
```

### JavaScript API

You can also interact with the canvas programmatically:

```javascript
// Focus on a specific item
canvasBoard.focusOnItemById('box-1');

// Simulate a POST request
simulatePostRequest('box-2');

// Add a new box
canvasBoard.addBox(300, 400, 'New Box', 'Box content');
```

## Keyboard Shortcuts

- **Delete**: Delete the selected box
- **Mouse Wheel**: Zoom in/out
- **Click + Drag**: Pan the canvas
- **Click + Drag on Box**: Move the box

## File Structure

```
canvas-board/
├── index.html          # Main HTML file
├── styles.css          # CSS styles
├── script.js           # JavaScript functionality
├── server.js           # Express server
├── canvas_data/        # Data storage folder
│   └── canvas-data.json # Persistent data storage
├── test.html           # API testing interface
├── package.json        # Dependencies
└── README.md           # This file
```

## Data Storage

The canvas data is automatically saved to `canvas_data/canvas-data.json` with the following structure:

```json
{
  "boxes": [
    {
      "id": "1",
      "x": 100,
      "y": 100,
      "title": "Box Title",
      "content": "Box content"
    }
  ],
  "connections": [
    {
      "id": "conn-1",
      "from": { "boxId": "1", "side": "right" },
      "to": { "boxId": "2", "side": "left" }
    }
  ],
  "viewport": {
    "zoom": 1,
    "panX": 0,
    "panY": 0
  }
}
```

## Customization

### Styling
Modify `styles.css` to change colors, fonts, and layout:
- Box colors and borders
- Toolbar appearance
- Canvas background
- Animation effects

### Functionality
Extend `script.js` to add new features:
- Different box types
- Connection lines between boxes
- Multi-select functionality
- Undo/redo operations

## Browser Support

- Chrome 60+
- Firefox 55+
- Safari 12+
- Edge 79+

## Development

For development with auto-restart:
```bash
npm run dev
```

## License

MIT License - feel free to use this project for your own applications!
