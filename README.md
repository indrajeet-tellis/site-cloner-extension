# 🌐 Site Cloner - Chrome Extension

A powerful Chrome extension that clones any website with **100% pixel-perfect accuracy**. Extract complete DOM structure, capture all assets (images, CSS, fonts), and download working websites as HTML/ZIP files - completely offline with no external dependencies.

## ✨ Features

### 🎯 Core Functionality
- **Complete Website Cloning** - Captures entire webpage structure with pixel-perfect accuracy
- **Asset Collection** - Downloads all images, CSS, fonts, SVGs, and other resources
- **Cross-origin Support** - Handles resources from different domains
- **Local Downloads** - Export as HTML + ZIP packages, no cloud required
- **Advanced Filtering** - Removes tracking, analytics, and unwanted scripts

### 🛠️ Advanced Options
- **Lean Mode** - Optimizes file size while maintaining visual fidelity
- **Script Filtering** - Removes analytics, tracking, external scripts
- **Asset Strategies** - Linked (separate files) or Absolute (absolute URLs)
- **Responsive Design** - Preserves original layouts and breakpoints
- **HTML Correction** - Fixes invalid DOM nesting and structure issues

### 🎨 User Experience
- **Real-time Progress** - Detailed status updates during cloning
- **Professional UI** - Clean, modern interface with dark/light themes
- **No Authentication** - Works immediately without signup
- **Offline Operation** - Completely functional without internet after installation

## 🚀 Installation

### From Chrome Web Store
1. Visit the Chrome Web Store
2. Search for "Site Cloner"
3. Click "Add to Chrome"
4. Grant necessary permissions

### Manual Installation
1. Clone this repository:
   ```bash
   git clone https://github.com/indrajeet-tellis/site-cloner-extension.git
   cd site-cloner-extension
   ```
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked"
5. Select the `site-cloner-extension` directory

## 📖 How to Use

1. **Navigate** to any website you want to clone
2. **Click** the Site Cloner extension icon in your toolbar
3. **Configure** options (optional):
   - **Asset Strategy**: Choose "Linked" or "Absolute" URLs
   - **Lean Mode**: Enable for smaller file sizes
   - **Script Filter**: Remove unwanted scripts
4. **Click "COPY DESIGN"** to start cloning
5. **Watch progress** in real-time
6. **Click "DOWNLOAD"** when cloning completes
7. **Get your complete website** as a ZIP file with all assets

## ⚙️ Configuration Options

### Asset Strategy
- **Linked**: Downloads assets separately (recommended for offline use)
- **Absolute**: Uses absolute URLs (smaller HTML, requires internet)

### Script Filters
- `tracking` - Remove analytics and tracking scripts
- `sameorigin` - Remove scripts from same domain
- `external` - Remove scripts from external domains
- `inline-tracking` - Remove inline tracking scripts
- `large-inline` - Remove large inline scripts (>10KB)
- `small-init` - Remove small initialization scripts
- `frameworks` - Remove framework runtime (React, Vue, etc.)
- `chunks` - Remove code-split bundles
- `backend` - Remove WebSocket and API scripts

### Lean Mode Options
- **Base64 Extraction**: Converts base64 assets to files
- **SVG Optimization**: Optimizes SVG code
- **Attribute Cleanup**: Removes unnecessary attributes
- **Whitespace Removal**: Reduces HTML size
- **Script Removal**: Eliminates script tags

## 🔧 Technical Details

### Architecture
- **Manifest V3** compliant Chrome extension
- **Background Service Worker** handles resource capture and processing
- **Content Scripts** inject into pages for DOM analysis
- **Network Interception** captures all page resources automatically
- **HTML Builder** creates responsive, corrected output

### Resource Capture Process
1. **Network Monitoring** - Intercepts all HTTP requests
2. **DOM Analysis** - Walks and analyzes page structure
3. **CSS Parsing** - Extracts URLs from stylesheets
4. **Font Discovery** - Captures @font-face declarations
5. **Asset Download** - Fetches and stores all resources
6. **HTML Reconstruction** - Builds clean, responsive HTML

### File Structure
```
site-cloner-extension/
├── manifest.json              # Extension configuration
├── background/
│   └── service-worker.js      # Main cloning logic
├── content/                    # Page injection scripts
│   ├── freezer.js            # DOM capture and analysis
│   ├── html-compressor.js    # Lean mode optimization
│   └── script-classifier.js  # Script type classification
├── core/                      # Core functionality
│   ├── builder.js            # HTML reconstruction
│   ├── embed-assets.js       # Asset embedding
│   └── html-corrector.js     # HTML validation and fixing
├── popup/                     # User interface
│   ├── popup.html            # Extension popup UI
│   ├── popup.js              # UI logic and event handling
│   └── popup-custom.css      # UI styling
├── lib/                       # Third-party libraries
│   ├── jszip.min.js          # ZIP file creation
│   └── prettier-*.min.js     # Code formatting
└── icons/                     # Extension icons
```

## 🛠️ Development

### Building from Source
The extension is built with vanilla JavaScript and doesn't require compilation.

### Key Files to Modify
- `manifest.json` - Extension metadata and permissions
- `config/environment.js` - Configuration settings
- `popup/popup.html` - User interface
- `background/service-worker.js` - Core cloning logic

### Debugging
- **Extension Console**: `chrome://extensions/` → Site Cloner → "Inspect views: background page"
- **Popup Console**: Right-click extension popup → "Inspect"
- **Content Scripts**: Open Developer Tools on any page → Console

## 🔒 Privacy & Security

- **No Data Collection** - Works completely offline
- **No External Servers** - No communication with external services
- **Local Processing** - All cloning happens on your machine
- **No Tracking** - Does not track user activity or browsing
- **Open Source** - Full code transparency and auditability

## 📝 Requirements

- **Chrome Browser** (version 88+)
- **Chrome Developer Mode** (for manual installation)
- **Basic Permissions**:
  - `activeTab` - Access current tab content
  - `webRequest` - Monitor network requests for assets
  - `scripting` - Inject scripts for DOM analysis
  - `storage` - Save settings and clone data
  - `<all_urls>` - Access any website for cloning

## 🤝 Contributing

Contributions are welcome! Please feel free to submit issues and enhancement requests.

### Development Setup
1. Fork the repository
2. Clone your fork locally
3. Make changes in a feature branch
4. Test thoroughly with different websites
5. Submit a pull request with clear description

### Areas for Improvement
- **Enhanced Asset Filtering** - More granular control over what gets captured
- **Export Formats** - Support for additional formats (Markdown, etc.)
- **Template System** - Custom HTML templates for different use cases
- **Performance Optimization** - Faster processing for large sites

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

Based on the SuperDesign website cloning technology, converted to a standalone open-source extension.

---

**Made with ❤️ for developers, designers, and anyone who needs to clone websites efficiently and privately.**