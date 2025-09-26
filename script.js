import * as echarts from 'https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.esm.min.js';

class CanvasBoard {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.canvasContainer = document.getElementById('canvasContainer');
        this.boxes = new Map();
        this.boxCounter = 0;
        this.connections = new Map();
        this.connectionCounter = 0;
        this.isConnecting = false;
        this.connectionStart = null;
        
        // Viewport state
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        
        // Interaction state
        this.isDragging = false;
        this.isPanning = false;
        this.dragStart = { x: 0, y: 0 };
        this.panStart = { x: 0, y: 0 };
        this.selectedBox = null;
        
        // Live update properties
        this.lastDataHash = null;
        this.updateInterval = null;
        this.isUpdating = false;
        
        // Real-time connection
        this.eventSource = null;
        
        // Active box management
        this.activeBoxId = null;
        
        // Chart management
        this.charts = new Map(); // Store chart instances
        
        // Lottie management
        this.lottieAnimations = new Map(); // Store Lottie animation instances
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setupSVG();
        this.updateViewport();
        this.updateStatusBar();
        this.drawAreaOutlines();
        
        // Try to load data from server, fallback to demo data
        this.loadDataFromServer();

        // Start live updates
        this.startLiveUpdates();
        
        // Start real-time connection
        this.startRealTimeConnection();
        
        // If no boxes after a short delay, add demo data
        setTimeout(() => {
            if (this.boxes.size === 0) {
                console.log('No boxes found, adding demo data...');
                this.addBox(100, 100, 'Welcome Box', 'This is a sample box');
                this.addBox(400, 200, 'Another Box', 'You can drag me around');
                this.addBox(200, 400, 'Third Box', 'Try focusing on me!');
                
                // Add example boxes with charts
                this.addBox(700, 100, 'Sales Analytics', 'Weekly sales performance');
                this.addBox(1000, 100, 'Trend Analysis', 'Monthly growth trends');
                this.addBox(700, 400, 'Performance Metrics', 'System performance data');
                
                // Add charts to the example boxes after a short delay
                setTimeout(() => {
                    this.addExampleCharts();
                }, 1500);
            }
        }, 1000);
    }

    setupEventListeners() {
        // Toolbar buttons
        document.getElementById('addBox').addEventListener('click', () => {
            const rect = this.canvasContainer.getBoundingClientRect();
            const centerX = (rect.width / 2 - this.panX) / this.zoom;
            const centerY = (rect.height / 2 - this.panY) / this.zoom;
            this.addBox(centerX, centerY);
        });

        document.getElementById('zoomIn').addEventListener('click', () => this.zoomIn());
        document.getElementById('zoomOut').addEventListener('click', () => this.zoomOut());
        document.getElementById('resetView').addEventListener('click', () => this.resetView());
        document.getElementById('focusItem').addEventListener('click', () => this.focusOnItem());

        // Canvas interactions
        this.canvasContainer.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.canvasContainer.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.canvasContainer.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvasContainer.addEventListener('wheel', this.handleWheel.bind(this));
        
        // Keyboard shortcuts
        document.addEventListener('keydown', this.handleKeyDown.bind(this));
        
        // Prevent context menu
        this.canvasContainer.addEventListener('contextmenu', e => e.preventDefault());
    }

    setupSVG() {
        this.arrowsSvg = document.getElementById('arrowsSvg');
        
        // Set SVG to match the canvas size dynamically
        this.updateSVGViewBox();
        
        // Create arrow marker definition
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
        marker.setAttribute('id', 'arrowhead');
        marker.setAttribute('markerWidth', '10');
        marker.setAttribute('markerHeight', '7');
        marker.setAttribute('refX', '9');
        marker.setAttribute('refY', '3.5');
        marker.setAttribute('orient', 'auto');
        
        const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        polygon.setAttribute('points', '0 0, 10 3.5, 0 7');
        polygon.setAttribute('class', 'arrow-marker');
        
        marker.appendChild(polygon);
        defs.appendChild(marker);
        this.arrowsSvg.appendChild(defs);
    }

    updateSVGViewBox() {
        // Remove viewBox to let SVG scale naturally with the canvas
        this.arrowsSvg.removeAttribute('viewBox');
        this.arrowsSvg.removeAttribute('preserveAspectRatio');
    }

    async drawAreaOutlines() {
        try {
            // Load zone configuration from server
            const response = await fetch('/api/zones');
            const data = await response.json();
            
            if (data.success && data.zones) {
                this.renderZones(data.zones, data.settings);
            } else {
                console.error('Failed to load zone configuration:', data.message);
                this.renderDefaultZones();
            }
        } catch (error) {
            console.error('Error loading zone configuration:', error);
            this.renderDefaultZones();
        }
    }

    renderZones(zones, settings = {}) {
        // Default settings
        const defaultSettings = {
            borderWidth: 3,
            borderStyle: 'solid',
            backgroundOpacity: 60,
            borderRadius: 8,
            labelFontSize: 12,
            labelFontWeight: 'bold',
            labelPadding: '2px 6px',
            labelBackgroundColor: 'rgba(255, 255, 255, 0.8)'
        };
        
        const finalSettings = { ...defaultSettings, ...settings };

        // Create area outlines container
        this.areaOutlines = document.createElement('div');
        this.areaOutlines.id = 'area-outlines';
        this.areaOutlines.style.position = 'absolute';
        this.areaOutlines.style.top = '0';
        this.areaOutlines.style.left = '0';
        this.areaOutlines.style.width = '100%';
        this.areaOutlines.style.height = '100%';
        this.areaOutlines.style.pointerEvents = 'none';
        this.areaOutlines.style.zIndex = '0';
        this.canvas.appendChild(this.areaOutlines);

        // Draw each zone
        zones.forEach(zone => {
            const areaDiv = document.createElement('div');
            areaDiv.className = 'area-outline';
            areaDiv.style.position = 'absolute';
            areaDiv.style.left = `${zone.x}px`;
            areaDiv.style.top = `${zone.y}px`;
            areaDiv.style.width = `${zone.width}px`;
            areaDiv.style.height = `${zone.height}px`;
            areaDiv.style.border = `${finalSettings.borderWidth}px ${finalSettings.borderStyle} ${zone.color}`;
            areaDiv.style.backgroundColor = `${zone.color}${finalSettings.backgroundOpacity.toString(16).padStart(2, '0')}`;
            areaDiv.style.borderRadius = `${finalSettings.borderRadius}px`;
            areaDiv.style.pointerEvents = 'none';
            areaDiv.style.zIndex = '0';

            // Add label
            const label = document.createElement('div');
            label.textContent = zone.label;
            label.style.position = 'absolute';
            label.style.top = '8px';
            label.style.left = '8px';
            label.style.fontSize = `${finalSettings.labelFontSize}px`;
            label.style.fontWeight = finalSettings.labelFontWeight;
            label.style.color = zone.color;
            label.style.backgroundColor = finalSettings.labelBackgroundColor;
            label.style.padding = finalSettings.labelPadding;
            label.style.borderRadius = '4px';
            label.style.pointerEvents = 'none';
            areaDiv.appendChild(label);

            this.areaOutlines.appendChild(areaDiv);
        });
    }

    renderDefaultZones() {
        // Fallback default zones
        const defaultZones = [
            { name: 'system-zone', x: 0, y: 0, width: 2000, height: 500, color: '#4CAF50', label: 'System Zone' },
            { name: 'patient-zone', x: 0, y: 500, width: 2000, height: 600, color: '#2196F3', label: 'Patient Zone' },
            { name: 'diagnostic-zone', x: 0, y: 1100, width: 2000, height: 500, color: '#FF9800', label: 'Diagnostic Zone' },
            { name: 'patient-action-zone', x: 1200, y: 500, width: 800, height: 600, color: '#9C27B0', label: 'Patient Action Zone' },
            { name: 'planning-zone', x: 0, y: 500, width: 800, height: 600, color: '#F44336', label: 'Planning Zone' }
        ];
        
        this.renderZones(defaultZones);
    }

    // Live update functionality
    startLiveUpdates() {
        console.log('Starting live updates...');
        // Check for updates every 2 seconds
        this.updateInterval = setInterval(() => {
            this.checkForUpdates();
        }, 2000);
    }

    stopLiveUpdates() {
        if (this.updateInterval) {
            clearInterval(this.updateInterval);
            this.updateInterval = null;
            console.log('Live updates stopped');
        }
    }

    async checkForUpdates() {
        if (this.isUpdating) return;
        
        try {
            this.isUpdating = true;
            const response = await fetch('/api/canvas-data');
            const data = await response.json();
            
            // Create a hash of the current data to detect changes
            const currentHash = this.createDataHash(data);
            
            if (this.lastDataHash && currentHash !== this.lastDataHash) {
                console.log('Data changes detected, updating canvas...');
                await this.updateCanvasData(data);
            }
            
            this.lastDataHash = currentHash;
        } catch (error) {
            console.error('Error checking for updates:', error);
        } finally {
            this.isUpdating = false;
        }
    }

    createDataHash(data) {
        // Create a simple hash of the data to detect changes
        const dataString = JSON.stringify({
            boxes: data.boxes || [],
            connections: data.connections || [],
            viewport: data.viewport || {}
        });
        
        // Simple hash function
        let hash = 0;
        for (let i = 0; i < dataString.length; i++) {
            const char = dataString.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return hash.toString();
    }

    async updateCanvasData(newData) {
        // Store current viewport state
        const currentZoom = this.zoom;
        const currentPanX = this.panX;
        const currentPanY = this.panY;
        
        console.log('Updating canvas with new data...');
        
        // Clear existing boxes and connections
        this.boxes.clear();
        this.connections.clear();
        
        // Clear the canvas
        const existingBoxes = this.canvas.querySelectorAll('.box');
        existingBoxes.forEach(box => box.remove());
        
        // Clear existing arrows
        const existingArrows = this.arrowsSvg.querySelectorAll('.arrow-line');
        existingArrows.forEach(arrow => arrow.remove());
        
        // Add new boxes
        if (newData.boxes) {
            newData.boxes.forEach(boxData => {
                this.addBoxFromData(boxData);
            });
        }
        
        // Add new connections
        if (newData.connections) {
            newData.connections.forEach(connection => {
                this.addConnectionFromData(connection);
            });
        }
        
        // Update counters
        if (newData.boxes && newData.boxes.length > 0) {
            const maxBoxId = Math.max(...newData.boxes.map(box => parseInt(box.id) || 0));
            this.boxCounter = Math.max(this.boxCounter, maxBoxId);
        }
        
        if (newData.connections && newData.connections.length > 0) {
            const maxConnId = Math.max(...newData.connections.map(conn => {
                const match = conn.id.match(/conn-(\d+)/);
                return match ? parseInt(match[1]) : 0;
            }));
            this.connectionCounter = Math.max(this.connectionCounter, maxConnId);
        }
        
        // Restore viewport state
        this.zoom = currentZoom;
        this.panX = currentPanX;
        this.panY = currentPanY;
        this.updateViewport();
        
        // Update status bar
        this.updateStatusBar();
        
        // Refresh all box lists and resize boxes
        setTimeout(() => {
            this.refreshAllBoxLists();
            this.resizeAllBoxes();
            this.resizeAllCharts();
        }, 100);
        
        console.log('Canvas updated successfully');
    }

    async loadDataFromServer() {
        try {
            console.log('Loading data from server...');
            const response = await fetch('/api/canvas-data');
            const data = await response.json();
            console.log('Server data loaded:', data);
            
            // Clear existing boxes and connections
            this.boxes.clear();
            this.connections.clear();
            
            // Clear only the boxes, keep the SVG
            const existingBoxes = this.canvas.querySelectorAll('.box');
            existingBoxes.forEach(box => box.remove());
            
            // Clear existing arrows
            const existingArrows = this.arrowsSvg.querySelectorAll('.arrow-line');
            existingArrows.forEach(arrow => arrow.remove());
            
            // Add boxes from server data
            if (data.boxes) {
                data.boxes.forEach(boxData => {
                    this.addBoxFromData(boxData);
                });
            }
            
            // Add connections from server data
            if (data.connections) {
                data.connections.forEach(connection => {
                    this.addConnectionFromData(connection);
                });
            }
            
            // Load active box state
            if (data.activeBox) {
                this.setActiveBox(data.activeBox);
            }
            
            // Update counters to avoid conflicts
            if (data.boxes && data.boxes.length > 0) {
                const maxBoxId = Math.max(...data.boxes.map(box => parseInt(box.id) || 0));
                this.boxCounter = Math.max(this.boxCounter, maxBoxId);
            }
            
            if (data.connections && data.connections.length > 0) {
                const maxConnId = Math.max(...data.connections.map(conn => {
                    const match = conn.id.match(/conn-(\d+)/);
                    return match ? parseInt(match[1]) : 0;
                }));
                this.connectionCounter = Math.max(this.connectionCounter, maxConnId);
            }
            
            this.updateStatusBar();
            
            // Refresh all box lists after loading
            this.refreshAllBoxLists();
            
            // Ensure all boxes are properly sized after a short delay
            setTimeout(() => {
                this.resizeAllBoxes();
            }, 100);
        } catch (error) {
            console.error('Error loading data from server:', error);
            console.log('Falling back to demo data...');
            // Fallback to demo data
            this.addBox(100, 100, 'Welcome Box', 'This is a sample box');
            this.addBox(400, 200, 'Another Box', 'You can drag me around');
            this.addBox(200, 400, 'Third Box', 'Try focusing on me!');
        }
    }

    addBoxFromData(boxData) {
        console.log('Adding box from data:', boxData);
        const boxElement = document.createElement('div');
        boxElement.className = 'box';
        boxElement.id = boxData.id;
        boxElement.style.left = `${boxData.x}px`;
        boxElement.style.top = `${boxData.y}px`;
        boxElement.style.backgroundColor = boxData.color || this.getRandomColor();
        
        boxElement.innerHTML = `
            <div class="box-content">
                <div class="box-title">${this.escapeHtml(boxData.title)}</div>
                <div class="box-description">${this.escapeHtml(boxData.content)}</div>
                <div class="box-list" id="list-${boxData.id}">
                    <!-- List items will be added here -->
                </div>
            </div>
            <div class="connection-point top" data-side="top"></div>
            <div class="connection-point bottom" data-side="bottom"></div>
            <div class="connection-point left" data-side="left"></div>
            <div class="connection-point right" data-side="right"></div>
        `;
        
        // Make box draggable
        this.makeBoxDraggable(boxElement);
        
        // Add connection functionality
        this.addConnectionHandlers(boxElement);
        
        this.canvas.appendChild(boxElement);
        this.boxes.set(boxData.id, {
            element: boxElement,
            id: boxData.id,
            x: boxData.x,
            y: boxData.y,
            title: boxData.title,
            content: boxData.content,
            color: boxData.color || this.getRandomColor(),
            items: boxData.items || [], // Load items from data or initialize empty
            chart: boxData.chart || null // Load chart data if exists
        });
        
        // Update the list display after setting the data
        this.updateBoxList(boxData.id);
        
        // Create chart if chart data exists
        if (boxData.chart && boxData.chart.config) {
            setTimeout(() => {
                this.createChart(boxData.id, boxData.chart.config);
            }, 100);
        }

        // Create Lottie animation if lottie data exists
        if (boxData.lottie && boxData.lottie.config) {
            console.log(`Creating Lottie animation for box: ${boxData.id}`, boxData.lottie.config);
            setTimeout(() => {
                this.createLottieAnimation(boxData.id, boxData.lottie.config);
            }, 100);
        }
    }

    addConnectionFromData(connection) {
        this.connections.set(connection.id, connection);
        this.drawConnection(connection);
    }

    updateConnections() {
        // Clear all existing SVG lines
        this.arrowsSvg.querySelectorAll('.arrow-line').forEach(line => line.remove());
        
        // Only show connections for the active box
        if (this.activeBoxId) {
            this.connections.forEach(connection => {
                // Show connection if it involves the active box
                if (connection.from.boxId === this.activeBoxId || connection.to.boxId === this.activeBoxId) {
                    this.drawConnection(connection);
                }
            });
        }
    }

    addBox(x = 100, y = 100, title = null, content = null, color = null) {
        // Find the next available ID
        let boxId;
        do {
            this.boxCounter++;
            boxId = `${this.boxCounter}`;
        } while (this.boxes.has(boxId));
        
        const boxTitle = title || `Box ${this.boxCounter}`;
        const boxContent = content || `This is box ${this.boxCounter}. You can drag it around the canvas.`;
        const boxColor = color || this.getRandomColor();
        
        const boxElement = document.createElement('div');
        boxElement.className = 'box new';
        boxElement.id = boxId;
        boxElement.style.left = `${x}px`;
        boxElement.style.top = `${y}px`;
        boxElement.style.backgroundColor = boxColor;
        
        boxElement.innerHTML = `
            <div class="box-content">
                <div class="box-title">${this.escapeHtml(boxTitle)}</div>
                <div class="box-description">${this.escapeHtml(boxContent)}</div>
                <div class="box-list" id="list-${boxId}">
                    <!-- List items will be added here -->
                </div>
            </div>
            <div class="connection-point top" data-side="top"></div>
            <div class="connection-point bottom" data-side="bottom"></div>
            <div class="connection-point left" data-side="left"></div>
            <div class="connection-point right" data-side="right"></div>
        `;
        
        // Make box draggable
        this.makeBoxDraggable(boxElement);
        
        // Add connection functionality
        this.addConnectionHandlers(boxElement);
        
        this.canvas.appendChild(boxElement);
        this.boxes.set(boxId, {
            element: boxElement,
            id: boxId,
            x: x,
            y: y,
            title: boxTitle,
            content: boxContent,
            color: boxColor,
            items: [] // Initialize empty list
        });
        
        // Update the list display for new boxes
        this.updateBoxList(boxId);
        
        this.updateStatusBar();
        
        // Remove animation class after animation completes
        setTimeout(() => {
            boxElement.classList.remove('new');
        }, 300);
        
        return boxId;
    }

    makeBoxDraggable(boxElement) {
        let isDragging = false;
        let startX, startY, initialX, initialY;
        
        boxElement.addEventListener('mousedown', (e) => {
            if (e.target.classList.contains('box-delete')) return;
            
            e.stopPropagation();
            isDragging = true;
            this.selectedBox = boxElement.id;
            this.updateBoxSelection();
            
            startX = e.clientX;
            startY = e.clientY;
            
            const rect = boxElement.getBoundingClientRect();
            initialX = rect.left;
            initialY = rect.top;
            
            boxElement.classList.add('dragging');
            document.body.style.cursor = 'grabbing';
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            
            const deltaX = (e.clientX - startX) / this.zoom;
            const deltaY = (e.clientY - startY) / this.zoom;
            
            const newX = initialX / this.zoom + deltaX;
            const newY = initialY / this.zoom + deltaY;
            
            boxElement.style.left = `${newX}px`;
            boxElement.style.top = `${newY}px`;
            
            // Update box position in our data
            const boxData = this.boxes.get(boxElement.id);
            if (boxData) {
                boxData.x = newX;
                boxData.y = newY;
            }
            
            // Update connections when box moves
            this.updateConnections();
        });
        
        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                boxElement.classList.remove('dragging');
                document.body.style.cursor = '';
            }
        });

        // Add click handler for chart animation (separate from dragging)
        let clickStartTime = 0;
        let clickStartX = 0;
        let clickStartY = 0;
        
        boxElement.addEventListener('mousedown', (e) => {
            clickStartTime = Date.now();
            clickStartX = e.clientX;
            clickStartY = e.clientY;
        });
        
        boxElement.addEventListener('click', (e) => {
            const clickDuration = Date.now() - clickStartTime;
            const clickDistance = Math.sqrt(
                Math.pow(e.clientX - clickStartX, 2) + 
                Math.pow(e.clientY - clickStartY, 2)
            );
            
            // Only trigger if it's a quick click (not a drag)
            if (clickDuration < 200 && clickDistance < 10) {
                e.stopPropagation();
                console.log(`Box clicked: ${boxElement.id}`);
                this.selectedBox = boxElement.id;
                this.updateBoxSelection();
                
                // Animate chart if it exists
                this.animateChart(boxElement.id);
            }
        });
    }

    getRandomColor() {
        const colors = [
            '#FFE5E5', '#E5F3FF', '#E5FFE5', '#FFF5E5', '#F5E5FF',
            '#FFE5F5', '#E5FFFF', '#FFFFE5', '#F0F8FF', '#F5F5DC'
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    escapeHtml(text) {
        if (!text) return '';
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Chart management methods
    createChart(boxId, chartConfig) {
        const boxData = this.boxes.get(boxId);
        if (!boxData) return null;

        // Create chart container
        const chartContainer = document.createElement('div');
        chartContainer.className = 'chart-container';
        chartContainer.id = `chart-${boxId}`;

        // Add chart container to box
        const boxContent = boxData.element.querySelector('.box-content');
        const existingChart = boxContent.querySelector('.box-chart');
        if (existingChart) {
            existingChart.remove();
        }

        const chartDiv = document.createElement('div');
        chartDiv.className = 'box-chart';
        chartDiv.appendChild(chartContainer);
        boxContent.appendChild(chartDiv);

        // Initialize ECharts
        const myChart = echarts.init(chartContainer);
        
        // Create option object with animation
        const option = {
            xAxis: {
                type: 'category',
                data: chartConfig.xAxis.data
            },
            yAxis: {
                type: 'value'
            },
            series: [
                {
                    data: chartConfig.series[0].data,
                    type: 'bar',
                    animation: true,
                    animationDuration: 1000,
                    animationEasing: 'cubicOut',
                    animationDelay: function (idx) {
                        return idx * 100; // Stagger animation
                    }
                }
            ],
            animation: true,
            animationDuration: 1000,
            animationEasing: 'cubicOut'
        };
        
        // Add responsive grid to prevent overflow
        option.grid = {
            left: '10%',
            right: '10%',
            top: '10%',
            bottom: '10%',
            containLabel: true
        };
        
        // Use the exact pattern from your example
        option && myChart.setOption(option);

        // Store chart instance
        this.charts.set(boxId, myChart);
        console.log(`Chart created for box: ${boxId}`);

        // Resize chart when box is resized
        this.adjustBoxSize(boxId);

        return myChart;
    }

    updateChart(boxId, newConfig) {
        const chart = this.charts.get(boxId);
        if (chart) {
            chart.setOption(newConfig, true);
        }
    }

    removeChart(boxId) {
        const chart = this.charts.get(boxId);
        if (chart) {
            chart.dispose();
            this.charts.delete(boxId);
        }

        const boxData = this.boxes.get(boxId);
        if (boxData) {
            const chartDiv = boxData.element.querySelector('.box-chart');
            if (chartDiv) {
                chartDiv.remove();
            }
        }
    }

    resizeChart(boxId) {
        const chart = this.charts.get(boxId);
        if (chart) {
            chart.resize();
        }
    }

    resizeAllCharts() {
        this.charts.forEach((chart, boxId) => {
            chart.resize();
        });
    }

    // Create a sample bar chart using the exact pattern from your example
    createSampleChart(boxId) {
        const boxData = this.boxes.get(boxId);
        if (!boxData) return null;

        // Create chart container
        const chartContainer = document.createElement('div');
        chartContainer.className = 'chart-container';
        chartContainer.id = `chart-${boxId}`;

        // Add chart container to box
        const boxContent = boxData.element.querySelector('.box-content');
        const existingChart = boxContent.querySelector('.box-chart');
        if (existingChart) {
            existingChart.remove();
        }

        const chartDiv = document.createElement('div');
        chartDiv.className = 'box-chart';
        chartDiv.appendChild(chartContainer);
        boxContent.appendChild(chartDiv);

        // Use the exact pattern from your example
        const myChart = echarts.init(chartContainer);
        const option = {
            xAxis: {
                type: 'category',
                data: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
            },
            yAxis: {
                type: 'value'
            },
            series: [
                {
                    data: [120, 200, 150, 80, 70, 110, 130],
                    type: 'bar',
                    animation: true,
                    animationDuration: 1000,
                    animationEasing: 'cubicOut',
                    animationDelay: function (idx) {
                        return idx * 100; // Stagger animation
                    }
                }
            ],
            animation: true,
            animationDuration: 1000,
            animationEasing: 'cubicOut'
        };

        // Add responsive grid
        option.grid = {
            left: '10%',
            right: '10%',
            top: '10%',
            bottom: '10%',
            containLabel: true
        };

        option && myChart.setOption(option);

        // Store chart instance
        this.charts.set(boxId, myChart);

        // Resize chart when box is resized
        this.adjustBoxSize(boxId);

        return myChart;
    }

    // Create a sample line chart
    createLineChart(boxId) {
        const chartConfig = {
            xAxis: {
                type: 'category',
                data: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
            },
            yAxis: {
                type: 'value'
            },
            series: [
                {
                    data: [820, 932, 901, 934, 1290, 1330],
                    type: 'line',
                    smooth: true,
                    itemStyle: {
                        color: '#ff6b6b'
                    }
                }
            ],
            grid: {
                left: '10%',
                right: '10%',
                top: '10%',
                bottom: '10%'
            }
        };
        
        return this.createChart(boxId, chartConfig);
    }

    // Add example charts to demonstrate different chart types
    addExampleCharts() {
        console.log('Adding example charts...');
        
        // Find the example boxes by their titles
        const salesBox = Array.from(this.boxes.values()).find(box => box.title === 'Sales Analytics');
        const trendBox = Array.from(this.boxes.values()).find(box => box.title === 'Trend Analysis');
        const performanceBox = Array.from(this.boxes.values()).find(box => box.title === 'Performance Metrics');
        
        if (salesBox) {
            // Sales Analytics - Bar chart with weekly data
            const salesConfig = {
                xAxis: {
                    type: 'category',
                    data: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
                },
                yAxis: {
                    type: 'value',
                    name: 'Sales ($)'
                },
                series: [
                    {
                        data: [120, 200, 150, 80, 70, 110, 130],
                        type: 'bar',
                        itemStyle: {
                            color: '#0078d4'
                        },
                        name: 'Sales'
                    }
                ],
                grid: {
                    left: '10%',
                    right: '10%',
                    top: '10%',
                    bottom: '10%'
                },
                title: {
                    text: 'Weekly Sales',
                    left: 'center',
                    textStyle: {
                        fontSize: 12
                    }
                }
            };
            this.createChart(salesBox.id, salesConfig);
        }
        
        if (trendBox) {
            // Trend Analysis - Line chart with monthly data
            const trendConfig = {
                xAxis: {
                    type: 'category',
                    data: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug']
                },
                yAxis: {
                    type: 'value',
                    name: 'Growth (%)'
                },
                series: [
                    {
                        data: [820, 932, 901, 934, 1290, 1330, 1320, 1200],
                        type: 'line',
                        smooth: true,
                        itemStyle: {
                            color: '#ff6b6b'
                        },
                        name: 'Growth'
                    }
                ],
                grid: {
                    left: '10%',
                    right: '10%',
                    top: '10%',
                    bottom: '10%'
                },
                title: {
                    text: 'Monthly Growth',
                    left: 'center',
                    textStyle: {
                        fontSize: 12
                    }
                }
            };
            this.createChart(trendBox.id, trendConfig);
        }
        
        if (performanceBox) {
            // Performance Metrics - Pie chart with system metrics
            const performanceConfig = {
                series: [
                    {
                        type: 'pie',
                        radius: '60%',
                        data: [
                            { value: 335, name: 'CPU Usage' },
                            { value: 310, name: 'Memory' },
                            { value: 234, name: 'Disk I/O' },
                            { value: 135, name: 'Network' },
                            { value: 1548, name: 'Available' }
                        ],
                        itemStyle: {
                            borderRadius: 4,
                            borderColor: '#fff',
                            borderWidth: 2
                        },
                        label: {
                            show: true,
                            formatter: '{b}: {d}%'
                        }
                    }
                ],
                title: {
                    text: 'System Resources',
                    left: 'center',
                    textStyle: {
                        fontSize: 12
                    }
                },
                legend: {
                    orient: 'vertical',
                    left: 'left',
                    top: 'middle',
                    textStyle: {
                        fontSize: 10
                    }
                }
            };
            this.createChart(performanceBox.id, performanceConfig);
        }
        
        console.log('Example charts added successfully!');
    }

    // Test function to demonstrate the exact ES6 import pattern
    testEChartsPattern() {
        console.log('Testing ECharts ES6 import pattern...');
        
        // Create a test container
        const testContainer = document.createElement('div');
        testContainer.style.width = '300px';
        testContainer.style.height = '200px';
        testContainer.style.border = '1px solid #ccc';
        testContainer.style.margin = '10px';
        testContainer.style.cursor = 'pointer';
        document.body.appendChild(testContainer);
        
        // Use the exact pattern from your example
        const myChart = echarts.init(testContainer);
        const option = {
            xAxis: {
                type: 'category',
                data: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
            },
            yAxis: {
                type: 'value'
            },
            series: [
                {
                    data: [120, 200, 150, 80, 70, 110, 130],
                    type: 'bar',
                    animation: true,
                    animationDuration: 1000,
                    animationEasing: 'cubicOut',
                    animationDelay: function (idx) {
                        return idx * 100; // Stagger animation
                    }
                }
            ],
            animation: true,
            animationDuration: 1000,
            animationEasing: 'cubicOut'
        };
        
        option && myChart.setOption(option);
        
        // Add click handler to test animation
        testContainer.addEventListener('click', () => {
            console.log('Testing chart animation...');
            this.animateChart('test-chart');
        });
        
        // Store chart for animation testing
        this.charts.set('test-chart', myChart);
        
        console.log('ECharts ES6 import pattern test completed! Click the chart to test animation.');
        return myChart;
    }

    // Test animation for all charts
    testAllChartAnimations() {
        console.log('Testing animations for all charts...');
        this.charts.forEach((chart, boxId) => {
            console.log(`Testing animation for box: ${boxId}`);
            this.animateChart(boxId);
        });
    }

    // Test animation for a specific chart
    testChartAnimation(boxId) {
        console.log(`Testing animation for box: ${boxId}`);
        this.animateChart(boxId);
    }

    // Check if charts are loaded
    checkChartsStatus() {
        console.log('Charts status:');
        console.log(`Total charts: ${this.charts.size}`);
        this.charts.forEach((chart, boxId) => {
            console.log(`- Box ${boxId}: Chart exists`);
        });
        return this.charts.size;
    }

    // Lottie Animation Management Methods
    createLottieAnimation(boxId, lottieConfig) {
        console.log(`Creating Lottie animation for box: ${boxId}`, lottieConfig);
        
        const boxData = this.boxes.get(boxId);
        if (!boxData) {
            console.error(`Box data not found for: ${boxId}`);
            return null;
        }

        // Check if Lottie library is available
        if (typeof lottie === 'undefined') {
            console.error('Lottie library not loaded');
            return null;
        }

        // Create Lottie container
        const lottieContainer = document.createElement('div');
        lottieContainer.className = 'lottie-container';
        lottieContainer.id = `lottie-${boxId}`;

        // Add Lottie container to box
        const boxContent = boxData.element.querySelector('.box-content');
        if (!boxContent) {
            console.error(`Box content not found for: ${boxId}`);
            return null;
        }
        
        const existingLottie = boxContent.querySelector('.box-lottie');
        if (existingLottie) {
            existingLottie.remove();
        }

        const lottieDiv = document.createElement('div');
        lottieDiv.className = 'box-lottie';
        lottieDiv.appendChild(lottieContainer);
        boxContent.appendChild(lottieDiv);

        try {
            // Load animation data first if path is provided
            if (lottieConfig.path || lottieConfig.url) {
                const animationPath = lottieConfig.path || lottieConfig.url;
                console.log(`Loading Lottie animation from: ${animationPath}`);
                
                fetch(animationPath)
                    .then(response => {
                        if (!response.ok) {
                            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
                        }
                        return response.json();
                    })
                    .then(data => {
                        console.log('Lottie data loaded successfully');
                        
                        // Initialize Lottie animation with loaded data
                        const animation = lottie.loadAnimation({
                            container: lottieContainer,
                            renderer: 'svg',
                            loop: lottieConfig.loop !== false,
                            autoplay: lottieConfig.autoplay !== false,
                            animationData: data
                        });

                        // Add event listeners for debugging
                        animation.addEventListener('DOMLoaded', () => {
                            console.log(`Lottie animation DOM loaded for box: ${boxId}`);
                        });

                        animation.addEventListener('complete', () => {
                            console.log(`Lottie animation completed for box: ${boxId}`);
                        });

                        animation.addEventListener('loopComplete', () => {
                            console.log(`Lottie animation loop completed for box: ${boxId}`);
                        });

                        animation.addEventListener('error', (error) => {
                            console.error(`Lottie animation error for box ${boxId}:`, error);
                        });

                        // Store animation instance
                        this.lottieAnimations.set(boxId, animation);
                        console.log(`Lottie animation created for box: ${boxId}`);

                        // Resize box when animation is loaded
                        this.adjustBoxSize(boxId);
                    })
                    .catch(error => {
                        console.error(`Error loading Lottie file for box ${boxId}:`, error);
                    });
            } else if (lottieConfig.animationData) {
                // Initialize Lottie animation with provided data
                const animation = lottie.loadAnimation({
                    container: lottieContainer,
                    renderer: 'svg',
                    loop: lottieConfig.loop !== false,
                    autoplay: lottieConfig.autoplay !== false,
                    animationData: lottieConfig.animationData
                });

                // Add event listeners for debugging
                animation.addEventListener('DOMLoaded', () => {
                    console.log(`Lottie animation DOM loaded for box: ${boxId}`);
                });

                animation.addEventListener('complete', () => {
                    console.log(`Lottie animation completed for box: ${boxId}`);
                });

                animation.addEventListener('loopComplete', () => {
                    console.log(`Lottie animation loop completed for box: ${boxId}`);
                });

                animation.addEventListener('error', (error) => {
                    console.error(`Lottie animation error for box ${boxId}:`, error);
                });

                // Store animation instance
                this.lottieAnimations.set(boxId, animation);
                console.log(`Lottie animation created for box: ${boxId}`);

                // Resize box when animation is loaded
                this.adjustBoxSize(boxId);

                return animation;
            } else {
                console.error(`No valid animation data provided for box ${boxId}`);
                return null;
            }
        } catch (error) {
            console.error(`Error creating Lottie animation for box ${boxId}:`, error);
            return null;
        }
    }

    updateLottieAnimation(boxId, newConfig) {
        const animation = this.lottieAnimations.get(boxId);
        if (animation) {
            // Destroy existing animation
            animation.destroy();
            this.lottieAnimations.delete(boxId);
        }
        
        // Create new animation with updated config
        return this.createLottieAnimation(boxId, newConfig);
    }

    removeLottieAnimation(boxId) {
        const animation = this.lottieAnimations.get(boxId);
        if (animation) {
            animation.destroy();
            this.lottieAnimations.delete(boxId);
            
            // Remove Lottie container from box
            const boxData = this.boxes.get(boxId);
            if (boxData) {
                const existingLottie = boxData.element.querySelector('.box-lottie');
                if (existingLottie) {
                    existingLottie.remove();
                }
            }
            
            console.log(`Lottie animation removed for box: ${boxId}`);
        }
    }

    playLottieAnimation(boxId) {
        const animation = this.lottieAnimations.get(boxId);
        if (animation) {
            animation.play();
            console.log(`Playing Lottie animation for box: ${boxId}`);
        }
    }

    pauseLottieAnimation(boxId) {
        const animation = this.lottieAnimations.get(boxId);
        if (animation) {
            animation.pause();
            console.log(`Paused Lottie animation for box: ${boxId}`);
        }
    }

    stopLottieAnimation(boxId) {
        const animation = this.lottieAnimations.get(boxId);
        if (animation) {
            animation.stop();
            console.log(`Stopped Lottie animation for box: ${boxId}`);
        }
    }

    // Check if Lottie animations are loaded
    checkLottieStatus() {
        console.log('Lottie animations status:');
        console.log(`Total Lottie animations: ${this.lottieAnimations.size}`);
        this.lottieAnimations.forEach((animation, boxId) => {
            console.log(`- Box ${boxId}: Lottie animation exists`);
        });
        return this.lottieAnimations.size;
    }

    // Real-time connection methods
    startRealTimeConnection() {
        try {
            this.eventSource = new EventSource('/api/events');
            
            this.eventSource.onopen = () => {
                console.log('Real-time connection established');
            };
            
            this.eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    this.handleRealTimeEvent(data);
                } catch (error) {
                    console.error('Error parsing real-time event:', error);
                }
            };
            
            this.eventSource.onerror = (error) => {
                console.error('Real-time connection error:', error);
                // Attempt to reconnect after 5 seconds
                setTimeout(() => {
                    if (this.eventSource.readyState === EventSource.CLOSED) {
                        console.log('Attempting to reconnect...');
                        this.startRealTimeConnection();
                    }
                }, 5000);
            };
            
        } catch (error) {
            console.error('Failed to start real-time connection:', error);
        }
    }
    
    handleRealTimeEvent(data) {
        console.log('Received real-time event:', data);
        
        switch (data.type) {
            case 'connected':
                console.log(`Connected to real-time updates with ID: ${data.id}`);
                break;
                
            case 'focus-item':
                console.log(`Focusing on item: ${data.itemId}`);
                this.setActiveBox(data.activeBox);
                this.focusOnItemById(data.itemId, data.boxData);
                break;
                
            default:
                console.log('Unknown event type:', data.type);
        }
    }
    
    setActiveBox(boxId) {
        // Remove active class from all boxes
        document.querySelectorAll('.box').forEach(box => {
            box.classList.remove('active');
        });
        
        // Set new active box
        this.activeBoxId = boxId;
        
        if (boxId) {
            const activeBox = document.getElementById(`box-${boxId}`);
            if (activeBox) {
                activeBox.classList.add('active');
            }
        }
        
        // Update connection visibility
        this.updateConnections();
    }
    
    focusOnItemById(itemId, boxData) {
        if (!boxData) {
            console.error(`No box data provided for item: ${itemId}`);
            return;
        }
        
        console.log(`Focusing on box: ${itemId} at (${boxData.x}, ${boxData.y})`);
        
        // Set as active box
        this.setActiveBox(itemId);
        
        // Calculate target position (center the box in viewport)
        const canvasRect = this.canvasContainer.getBoundingClientRect();
        const targetX = (canvasRect.width / 2) - boxData.x;
        const targetY = (canvasRect.height / 2) - boxData.y;
        
        // Animate to the target position
        this.animateToPosition(targetX, targetY, 1.0);
    }
    
    animateToPosition(targetX, targetY, targetZoom) {
        const startX = this.panX;
        const startY = this.panY;
        const startZoom = this.zoom;
        
        const duration = 1000; // 1 second
        const startTime = Date.now();
        
        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            // Use easing function for smooth animation
            const easeProgress = 1 - Math.pow(1 - progress, 3); // ease-out cubic
            
            this.panX = startX + (targetX - startX) * easeProgress;
            this.panY = startY + (targetY - startY) * easeProgress;
            this.zoom = startZoom + (targetZoom - startZoom) * easeProgress;
            
            this.updateViewport();
            
            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                console.log('Focus animation completed');
            }
        };
        
        animate();
    }
    
    stopRealTimeConnection() {
        if (this.eventSource) {
            this.eventSource.close();
            this.eventSource = null;
            console.log('Real-time connection closed');
        }
    }

    // Test Lottie animation manually
    testLottieAnimation() {
        console.log('Testing Lottie animation...');
        
        // Check if Lottie library is loaded
        if (typeof lottie === 'undefined') {
            console.error('Lottie library not loaded!');
            return false;
        }
        
        console.log('Lottie library is loaded');
        
        // Test with animated-gem box
        const boxId = 'animated-gem';
        const boxData = this.boxes.get(boxId);
        
        if (!boxData) {
            console.error(`Box ${boxId} not found`);
            return false;
        }
        
        console.log(`Box ${boxId} found:`, boxData);
        
        // Check if box has lottie config
        if (!boxData.lottie || !boxData.lottie.config) {
            console.error(`Box ${boxId} has no lottie config`);
            return false;
        }
        
        console.log(`Box ${boxId} lottie config:`, boxData.lottie.config);
        
        // Try to create animation
        const animation = this.createLottieAnimation(boxId, boxData.lottie.config);
        
        if (animation) {
            console.log('Lottie animation created successfully');
            return true;
        } else {
            console.error('Failed to create Lottie animation');
            return false;
        }
    }

    // Animate chart when box becomes active
    animateChart(boxId) {
        console.log(`Attempting to animate chart for box: ${boxId}`);
        const chart = this.charts.get(boxId);
        if (!chart) {
            console.log(`No chart found for box: ${boxId}`);
            return;
        }

        try {
            // Get current option and data
            const currentOption = chart.getOption();
            console.log('Current chart option:', currentOption);
            
            if (!currentOption.series || !currentOption.series[0] || !currentOption.series[0].data) {
                console.log('No series data found in chart');
                return;
            }
            
            const originalData = currentOption.series[0].data;
            console.log('Original data:', originalData);
            
            // Create option with 0 values
            const resetOption = {
                series: [{
                    data: originalData.map(() => 0),
                    animation: false // Disable animation for reset
                }]
            };
            
            // Set to 0 values without animation
            chart.setOption(resetOption, false);
            console.log('Chart reset to 0 values');
            
            // Animate to original values
            setTimeout(() => {
                const animateOption = {
                    series: [{
                        data: originalData,
                        animation: true,
                        animationDuration: 1000,
                        animationEasing: 'cubicOut',
                        animationDelay: function (idx) {
                            return idx * 100; // Stagger animation
                        }
                    }]
                };
                chart.setOption(animateOption, false);
                console.log('Chart animation started');
            }, 100); // Increased delay to ensure reset is complete
            
        } catch (error) {
            console.error('Error animating chart:', error);
        }
    }

    // List management methods
    addListItem(boxId, item) {
        const boxData = this.boxes.get(boxId);
        if (!boxData) return false;
        
        const listItem = {
            id: Date.now() + Math.random(), // Unique ID
            text: item.text || item,
            status: item.status || 'active',
            priority: item.priority || 'normal'
        };
        
        boxData.items.push(listItem);
        this.updateBoxList(boxId);
        return true;
    }

    removeListItem(boxId, itemId) {
        const boxData = this.boxes.get(boxId);
        if (!boxData) return false;
        
        boxData.items = boxData.items.filter(item => item.id !== itemId);
        this.updateBoxList(boxId);
        return true;
    }

    updateBoxList(boxId) {
        console.log('Updating box list for:', boxId);
        const boxData = this.boxes.get(boxId);
        if (!boxData) {
            console.log('Box data not found for:', boxId);
            return;
        }
        
        const listContainer = document.getElementById(`list-${boxId}`);
        if (!listContainer) {
            console.log('List container not found for:', boxId);
            return;
        }
        
        console.log('Box items:', boxData.items);
        
        listContainer.innerHTML = '';
        
        if (boxData.items.length === 0) {
            listContainer.innerHTML = '';
            this.adjustBoxSize(boxId);
            return;
        }
        
        boxData.items.forEach(item => {
            const listItem = document.createElement('div');
            listItem.className = `list-item ${item.status} ${item.priority}`;
            listItem.innerHTML = `
                <span class="item-text">${item.text}</span>
            `;
            listContainer.appendChild(listItem);
        });
        
        // Adjust box size after adding items (with small delay to ensure DOM is rendered)
        setTimeout(() => {
            this.adjustBoxSize(boxId);
        }, 10);
    }

    refreshAllBoxLists() {
        console.log('Refreshing all box lists...');
        this.boxes.forEach((boxData, boxId) => {
            this.updateBoxList(boxId);
        });
    }

    resizeAllBoxes() {
        console.log('Resizing all boxes...');
        this.boxes.forEach((boxData, boxId) => {
            this.adjustBoxSize(boxId);
        });
    }

    adjustBoxSize(boxId) {
        const boxData = this.boxes.get(boxId);
        if (!boxData) return;
        
        const boxElement = boxData.element;
        const listContainer = document.getElementById(`list-${boxId}`);
        if (!listContainer) return;
        
        // Temporarily set height to auto to measure content
        boxElement.style.height = 'auto';
        boxElement.style.width = 'auto';
        
        // Get the actual content height
        const contentHeight = boxElement.scrollHeight;
        
        // Set minimum height and calculate width based on 1.5:1 aspect ratio
        const minHeight = 200;
        const finalHeight = Math.max(contentHeight, minHeight);
        
        // Calculate width based on 1.5:1 aspect ratio (width = height * 1.5)
        const calculatedWidth = finalHeight * 1.5;
        const minWidth = 300;
        const maxWidth = 600;
        const finalWidth = Math.max(Math.min(calculatedWidth, maxWidth), minWidth);
        
        // Set the box dimensions
        boxElement.style.height = `${finalHeight}px`;
        boxElement.style.width = `${finalWidth}px`;
        
        // Resize chart if it exists
        this.resizeChart(boxId);
        
        console.log(`Adjusted box ${boxId} to ${finalWidth}x${finalHeight}px (content: ${contentHeight}px, aspect ratio: ${(finalWidth/finalHeight).toFixed(2)}:1)`);
    }

    addConnectionHandlers(boxElement) {
        const connectionPoints = boxElement.querySelectorAll('.connection-point');
        
        connectionPoints.forEach(point => {
            point.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                this.startConnection(boxElement.id, point.dataset.side);
            });
        });
    }

    startConnection(boxId, side) {
        this.isConnecting = true;
        this.connectionStart = { boxId, side };
        this.canvasContainer.style.cursor = 'crosshair';
        
        // Add visual feedback
        const box = this.boxes.get(boxId);
        if (box) {
            box.element.classList.add('connecting');
        }
    }

    endConnection(boxId, side) {
        if (!this.isConnecting || !this.connectionStart) return;
        
        if (this.connectionStart.boxId !== boxId) {
            // Create connection
            this.createConnection(this.connectionStart.boxId, this.connectionStart.side, boxId, side);
        }
        
        // Reset connection state
        this.isConnecting = false;
        this.connectionStart = null;
        this.canvasContainer.style.cursor = '';
        
        // Remove visual feedback
        this.boxes.forEach(box => {
            box.element.classList.remove('connecting');
        });
    }

    createConnection(fromBoxId, fromSide, toBoxId, toSide) {
        // Find the next available connection ID
        let connectionId;
        do {
            this.connectionCounter++;
            connectionId = `conn-${this.connectionCounter}`;
        } while (this.connections.has(connectionId));
        
        const connection = {
            id: connectionId,
            from: { boxId: fromBoxId, side: fromSide },
            to: { boxId: toBoxId, side: toSide }
        };
        
        this.connections.set(connectionId, connection);
        this.drawConnection(connection);
        this.updateStatusBar();
    }

    drawConnection(connection) {
        const fromBox = this.boxes.get(connection.from.boxId);
        const toBox = this.boxes.get(connection.to.boxId);
        
        console.log(`Drawing connection ${connection.id}:`, {
            fromBoxId: connection.from.boxId,
            toBoxId: connection.to.boxId,
            fromBoxExists: !!fromBox,
            toBoxExists: !!toBox
        });
        
        if (!fromBox || !toBox) {
            console.log(`Cannot draw connection ${connection.id}: missing boxes`);
            return;
        }
        
        const fromPos = this.getConnectionPoint(fromBox, connection.from.side);
        const toPos = this.getConnectionPoint(toBox, connection.to.side);
        
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', fromPos.x);
        line.setAttribute('y1', fromPos.y);
        line.setAttribute('x2', toPos.x);
        line.setAttribute('y2', toPos.y);
        line.setAttribute('class', 'arrow-line');
        line.setAttribute('data-connection-id', connection.id);
        
        // Add click handler for selection
        line.addEventListener('click', (e) => {
            e.stopPropagation();
            this.selectConnection(connection.id);
        });
        
        this.arrowsSvg.appendChild(line);
    }

    getConnectionPoint(box, side) {
        const rect = box.element.getBoundingClientRect();
        const canvasRect = this.canvas.getBoundingClientRect();
        
        const x = parseFloat(box.element.style.left) + 100; // Center X
        const y = parseFloat(box.element.style.top) + 60;  // Center Y
        
        switch (side) {
            case 'top':
                return { x: x, y: parseFloat(box.element.style.top) };
            case 'bottom':
                return { x: x, y: parseFloat(box.element.style.top) + 120 };
            case 'left':
                return { x: parseFloat(box.element.style.left), y: y };
            case 'right':
                return { x: parseFloat(box.element.style.left) + 200, y: y };
            default:
                return { x: x, y: y };
        }
    }

    selectConnection(connectionId) {
        // Remove previous selection
        this.arrowsSvg.querySelectorAll('.arrow-line.selected').forEach(line => {
            line.classList.remove('selected');
        });
        
        // Select new connection
        const line = this.arrowsSvg.querySelector(`[data-connection-id="${connectionId}"]`);
        if (line) {
            line.classList.add('selected');
        }
    }

    deleteBox(boxId) {
        const boxData = this.boxes.get(boxId);
        if (boxData) {
            // Remove all connections involving this box
            this.connections.forEach((connection, connectionId) => {
                if (connection.from.boxId === boxId || connection.to.boxId === boxId) {
                    this.deleteConnection(connectionId);
                }
            });
            
            boxData.element.remove();
            this.boxes.delete(boxId);
            this.updateStatusBar();
        }
    }

    deleteConnection(connectionId) {
        const connection = this.connections.get(connectionId);
        if (connection) {
            // Remove SVG line
            const line = this.arrowsSvg.querySelector(`[data-connection-id="${connectionId}"]`);
            if (line) {
                line.remove();
            }
            
            this.connections.delete(connectionId);
            this.updateStatusBar();
        }
    }

    handleMouseDown(e) {
        if (e.target.closest('.box')) {
            // Check if clicking on connection point
            const connectionPoint = e.target.closest('.connection-point');
            if (connectionPoint && this.isConnecting) {
                const boxId = connectionPoint.closest('.box').id;
                const side = connectionPoint.dataset.side;
                this.endConnection(boxId, side);
                return;
            }
            return;
        }
        
        this.isPanning = true;
        this.panStart.x = e.clientX - this.panX;
        this.panStart.y = e.clientY - this.panY;
        this.canvasContainer.style.cursor = 'grabbing';
    }

    handleMouseMove(e) {
        if (this.isPanning) {
            this.panX = e.clientX - this.panStart.x;
            this.panY = e.clientY - this.panStart.y;
            this.updateViewport();
        }
    }

    handleMouseUp(e) {
        this.isPanning = false;
        this.canvasContainer.style.cursor = '';
    }

    handleWheel(e) {
        e.preventDefault();
        
        const rect = this.canvasContainer.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        const newZoom = Math.max(0.1, Math.min(3, this.zoom * zoomFactor));
        
        // Zoom towards mouse position
        const zoomRatio = newZoom / this.zoom;
        this.panX = mouseX - (mouseX - this.panX) * zoomRatio;
        this.panY = mouseY - (mouseY - this.panY) * zoomRatio;
        
        this.zoom = newZoom;
        this.updateViewport();
    }

    handleKeyDown(e) {
        if (e.key === 'Delete' && this.selectedBox) {
            this.deleteBox(this.selectedBox);
            this.selectedBox = null;
        }
    }

    zoomIn() {
        this.zoom = Math.min(3, this.zoom * 1.2);
        this.updateViewport();
    }

    zoomOut() {
        this.zoom = Math.max(0.1, this.zoom / 1.2);
        this.updateViewport();
    }

    resetView() {
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this.updateViewport();
    }

    focusOnItem() {
        const itemId = document.getElementById('itemIdInput').value.trim();
        if (!itemId) {
            alert('Please enter an item ID');
            return;
        }
        
        const boxData = this.boxes.get(itemId);
        if (!boxData) {
            alert(`Item with ID "${itemId}" not found`);
            return;
        }
        
        this.focusOnBox(boxData);
    }

    focusOnBox(boxData) {
        const rect = this.canvasContainer.getBoundingClientRect();
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        
        // First zoom out to see the big picture
        this.animateFocusSequence(boxData, centerX, centerY);
        
        // Select the box
        this.selectedBox = boxData.id;
        this.updateBoxSelection();
    }

    animateFocusSequence(boxData, centerX, centerY) {
        const startX = this.panX;
        const startY = this.panY;
        const startZoom = this.zoom;
        
        // Calculate target position for the box
        const targetX = centerX - (boxData.x + 100) * 1.0; // 100 is half box width, 1.0 is target zoom
        const targetY = centerY - (boxData.y + 60) * 1.0;  // 60 is half box height, 1.0 is target zoom
        
        // Phase 1: Zoom out first (0.5x zoom to see all items)
        const zoomOutDuration = 800; // 0.8 seconds
        const zoomInDuration = 1000;  // 1 second
        const totalDuration = zoomOutDuration + zoomInDuration;
        
        // Add visual feedback during animation
        this.canvasContainer.style.cursor = 'wait';
        
        const startTime = performance.now();
        
        const animate = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / totalDuration, 1);
            
            if (elapsed < zoomOutDuration) {
                // Phase 1: Zoom out
                const phase1Progress = elapsed / zoomOutDuration;
                const easeOut = 1 - Math.pow(1 - phase1Progress, 2);
                
                this.zoom = startZoom + (0.5 - startZoom) * easeOut;
                this.panX = startX + (0 - startX) * easeOut; // Center the view
                this.panY = startY + (0 - startY) * easeOut; // Center the view
                
            } else {
                // Phase 2: Zoom in to target
                const phase2Progress = (elapsed - zoomOutDuration) / zoomInDuration;
                const easeInOut = phase2Progress < 0.5 
                    ? 2 * phase2Progress * phase2Progress 
                    : 1 - Math.pow(-2 * phase2Progress + 2, 2) / 2;
                
                this.zoom = 0.5 + (1.0 - 0.5) * easeInOut;
                this.panX = 0 + (targetX - 0) * easeInOut;
                this.panY = 0 + (targetY - 0) * easeInOut;
            }
            
            this.updateViewport();
            
            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                // Animation complete, restore cursor
                this.canvasContainer.style.cursor = '';
            }
        };
        
        requestAnimationFrame(animate);
    }

    animateToPosition(targetX, targetY, targetZoom) {
        const startX = this.panX;
        const startY = this.panY;
        const startZoom = this.zoom;
        
        const duration = 1000; // 1 second
        const startTime = performance.now();
        
        const animate = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            // Easing function (ease-out)
            const easeOut = 1 - Math.pow(1 - progress, 3);
            
            this.panX = startX + (targetX - startX) * easeOut;
            this.panY = startY + (targetY - startY) * easeOut;
            this.zoom = startZoom + (targetZoom - startZoom) * easeOut;
            
            this.updateViewport();
            
            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };
        
        requestAnimationFrame(animate);
    }

    updateViewport() {
        this.canvas.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
        this.updateStatusBar();
        
        // Update SVG viewBox to match the current viewport
        this.updateSVGViewBox();
    }

    updateBoxSelection() {
        // Remove selection from all boxes
        this.boxes.forEach(boxData => {
            boxData.element.classList.remove('selected');
        });
        
        // Add selection to current box
        if (this.selectedBox) {
            const boxData = this.boxes.get(this.selectedBox);
            if (boxData) {
                boxData.element.classList.add('selected');
            }
        }
    }

    updateStatusBar() {
        document.getElementById('zoomLevel').textContent = `Zoom: ${Math.round(this.zoom * 100)}%`;
        const liveStatus = this.updateInterval ? '🟢 Live' : '🔴 Offline';
        document.getElementById('itemCount').textContent = `Items: ${this.boxes.size} | Connections: ${this.connections.size} | ${liveStatus}`;
        document.getElementById('viewportInfo').textContent = `Viewport: ${Math.round(this.panX)}, ${Math.round(this.panY)}`;
    }

    // API for external POST requests
    focusOnItemById(itemId) {
        const boxData = this.boxes.get(itemId);
        if (boxData) {
            this.focusOnBox(boxData);
            return true;
        }
        return false;
    }

    // Simulate POST request handling
    handlePostRequest(itemId) {
        console.log(`POST request received for item: ${itemId}`);
        const success = this.focusOnItemById(itemId);
        
        if (success) {
            console.log(`Successfully focused on item: ${itemId}`);
        } else {
            console.log(`Item not found: ${itemId}`);
        }
        
        return success;
    }
}

// Initialize the canvas board
const canvasBoard = new CanvasBoard();

// Simulate POST request handling (you can replace this with actual API calls)
window.simulatePostRequest = function(itemId) {
    return canvasBoard.handlePostRequest(itemId);
};

// Initialize the canvas board when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.canvasBoard = new CanvasBoard();
    // Make it globally accessible for testing
    window.canvasBoardInstance = window.canvasBoard;
});

// Example usage for testing
console.log('Canvas Board initialized!');
console.log('Try these commands in the console:');
console.log('- simulatePostRequest("1")');
console.log('- simulatePostRequest("2")');
console.log('- simulatePostRequest("3")');
