try {
  importScripts(
    "../lib/jszip.min.js",
    "../lib/spark-md5.min.js",
    "../core/builder.js",
    "../core/embed-assets.js",
    "../core/html-corrector.js",
    "../core/template-loader.js",
    "../config/environment.js"
  );
} catch (e) {
  console.error("Failed to load scripts:", e);
}

let captureState = {
  isCapturing: false,
  resources: new Map(),
  tabId: null,
  startTime: null
};

let pendingResources = new Set;

// Clone data storage
let cloneData = null;

function generateSessionId() {
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function extractDomainFolder(url) {
  try {
    return new URL(url).hostname.toLowerCase()
      .replace(/^www\./, "")
      .replace(/\./g, "_")
      .replace(/[^a-z0-9_-]/g, "") || "unknown";
  } catch (e) {
    return "unknown";
  }
}

function sendProgress(message, type = "process") {
  try {
    chrome.runtime.sendMessage({
      action: "progress",
      message: message,
      type: type
    }).catch(() => {});
  } catch (e) {
    // Ignore messaging errors
  }
}

function setupNetworkCapture(tabId) {
  const onBeforeRequest = (details) => {
    if (details.tabId === tabId && shouldCaptureResource(details.url, details.type)) {
      pendingResources.add(details.requestId);
    }
  };

  const onCompleted = async (details) => {
    if (details.tabId === tabId && pendingResources.has(details.requestId)) {
      pendingResources.delete(details.requestId);

      try {
        const response = await fetch(details.url, {
          credentials: "include",
          cache: "force-cache"
        });

        if (response.ok) {
          const arrayBuffer = await response.arrayBuffer();
          captureState.resources.set(details.url, new Uint8Array(arrayBuffer));
        }
      } catch (error) {
        // Ignore fetch errors
      }
    }
  };

  chrome.webRequest.onBeforeRequest.addListener(
    onBeforeRequest,
    {
      urls: ["<all_urls>"],
      tabId: tabId
    },
    []
  );

  chrome.webRequest.onCompleted.addListener(
    onCompleted,
    {
      urls: ["<all_urls>"],
      tabId: tabId
    },
    []
  );

  // Clean up after 30 seconds
  setTimeout(() => {
    chrome.webRequest.onBeforeRequest.removeListener(onBeforeRequest);
    chrome.webRequest.onCompleted.removeListener(onCompleted);
  }, 30000);
}

function shouldCaptureResource(url, type) {
  // Skip data URLs and chrome internal URLs
  if (url.startsWith("data:") || url.startsWith("chrome://")) return false;

  // Capture key resource types
  if (["image", "stylesheet", "font", "media"].includes(type)) return true;

  // Capture by file extension
  return [".css", ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp",
          ".woff", ".woff2", ".ttf", ".otf"].some(ext => url.includes(ext));
}

async function waitForResources() {
  const startTime = Date.now();
  let lastCount = -1;

  while (pendingResources.size > 0 && Date.now() - startTime < 5000) {
    if (pendingResources.size !== lastCount) {
      lastCount = pendingResources.size;
      if (lastCount > 0) {
        sendProgress(`⏳ Waiting for ${lastCount} resources...`);
      }
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  if (pendingResources.size > 0) {
    sendProgress(`⚠️ Timeout: ${pendingResources.size} resources still pending`);
  }
}

async function captureCSSResources() {
  const urlRegex = /url\((['"]?)([^'")]+)\1\)/g;
  const cssFiles = [];
  const foundUrls = new Map();

  // Find all CSS files in captured resources
  for (const [url, data] of captureState.resources) {
    if (url.endsWith(".css") || url.includes(".css?") || url.includes("/css/")) {
      cssFiles.push(url);
    }
  }

  // Extract URLs from CSS content
  for (const cssUrl of cssFiles) {
    const cssData = captureState.resources.get(cssUrl);
    if (!cssData) continue;

    const cssContent = new TextDecoder().decode(cssData);
    let match;

    while ((match = urlRegex.exec(cssContent)) !== null) {
      const resourceUrl = match[2];
      if (!resourceUrl.startsWith("data:") && !resourceUrl.startsWith("#")) {
        try {
          const absoluteUrl = new URL(resourceUrl, cssUrl).href;
          foundUrls.set(absoluteUrl, {
            fromCss: cssUrl,
            originalForm: resourceUrl
          });
        } catch (error) {
          // Skip invalid URLs
        }
      }
    }
  }

  // Download extracted resources
  const images = [];
  const fonts = [];
  const other = [];

  for (const [url, info] of foundUrls) {
    const lowerUrl = url.toLowerCase();
    if (lowerUrl.match(/\.(png|jpg|jpeg|gif|svg|webp|ico)(\?|#|$)/)) {
      images.push(url);
    } else if (lowerUrl.match(/\.(woff|woff2|ttf|otf|eot)(\?|#|$)/)) {
      fonts.push(url);
    } else {
      other.push(url);
    }
  }

  // Download images from CSS
  if (images.length > 0) {
    sendProgress(`🖼️ Fetching ${images.length} images from CSS...`);
    for (const url of images) {
      if (!captureState.resources.has(url)) {
        try {
          const response = await fetch(url, { credentials: "include", cache: "force-cache" });
          if (response.ok) {
            const arrayBuffer = await response.arrayBuffer();
            captureState.resources.set(url, new Uint8Array(arrayBuffer));
          }
        } catch (error) {
          // Skip errors
        }
      }
    }
  }

  // Download fonts from CSS
  if (fonts.length > 0) {
    sendProgress(`🔤 Fetching ${fonts.length} fonts from CSS...`);
    for (const url of fonts) {
      if (!captureState.resources.has(url)) {
        try {
          const response = await fetch(url, { credentials: "include", cache: "force-cache" });
          if (response.ok) {
            const arrayBuffer = await response.arrayBuffer();
            captureState.resources.set(url, new Uint8Array(arrayBuffer));
          }
        } catch (error) {
          // Skip errors
        }
      }
    }
  }
}

async function captureFonts(fontCss, baseUrl) {
  if (!fontCss || fontCss.length === 0) return;

  const fontUrls = new Map();
  const urlRegex = /url\((['"]?)(.+?)\1\)/g;

  for (const fontData of fontCss) {
    const cssText = typeof fontData === 'string' ? fontData : fontData.cssText;
    const base = typeof fontData === 'string' ? baseUrl : fontData.baseUrl;

    let match;
    while ((match = urlRegex.exec(cssText)) !== null) {
      const fontUrl = match[2];
      if (!fontUrl.startsWith("data:")) {
        try {
          const absoluteUrl = new URL(fontUrl, base).href;
          fontUrls.set(absoluteUrl, fontUrl);
        } catch (error) {
          // Skip invalid URLs
        }
      }
    }
  }

  if (fontUrls.size > 0) {
    sendProgress(`🔤 Fetching ${fontUrls.size} font files...`);
    let downloaded = 0;

    for (const [url, originalUrl] of fontUrls) {
      if (!captureState.resources.has(url)) {
        try {
          const response = await fetch(url);
          if (response.ok) {
            const arrayBuffer = await response.arrayBuffer();
            captureState.resources.set(url, new Uint8Array(arrayBuffer));
            downloaded++;

            if (downloaded % 5 === 0) {
              sendProgress(`🔤 Downloaded ${downloaded}/${fontUrls.size} fonts...`);
            }
          }
        } catch (error) {
          // Skip errors
        }
      }
    }
  }
}

async function captureSnapshot(tabId, options = {}) {
  const isAbsoluteMode = options.assetInjection === "absolute";

  sendProgress("💉 Injecting capture script...");
  await chrome.scripting.executeScript({
    target: { tabId: tabId },
    files: ["content/freezer.js"]
  });
  await new Promise(resolve => setTimeout(resolve, 50));

  sendProgress("⏸️ Stabilizing page animations...");
  await chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: async (scrollBeforeFreeze) => {
      await window.__ui2_stabilize({ scrollBeforeFreeze });
    },
    args: [options.scrollBeforeFreeze || false]
  });
  await new Promise(resolve => setTimeout(resolve, 50));

  // Apply lean mode if enabled
  let leanAssets = [];
  let leanMetrics = null;

  if (options.leanMode) {
    sendProgress("🧹 Applying lean compression...");

    try {
      const [initialSize] = await chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: () => document.documentElement.outerHTML.length
      });

      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ["content/script-classifier.js"]
      });
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ["content/html-compressor.js"]
      });
      await new Promise(resolve => setTimeout(resolve, 50));

      const scriptFilters = options.scriptFilters || "";
      const assetInjection = options.assetInjection || "linked";

      const [result] = await chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: async (filters, injection) => {
          return await window.__ui2_lean_compress({
            scriptFilters: filters,
            assetInjection: injection
          });
        },
        args: [scriptFilters, assetInjection]
      });

      if (result?.result) {
        leanAssets = result.result.assets || [];
        leanMetrics = result.result.metrics;

        // Store lean restorations
        captureState.leanRestorations = result.result.restorations;

        const [finalSize] = await chrome.scripting.executeScript({
          target: { tabId: tabId },
          func: () => document.documentElement.outerHTML.length
        });

        const sizeReduction = initialSize.result - finalSize.result;
        const percentage = (sizeReduction / initialSize.result * 100).toFixed(1);
        const savedKB = (sizeReduction / 1024).toFixed(1);

        sendProgress(`✨ Lean: ${leanAssets.length} assets, compression applied`);
        if (sizeReduction > 0) {
          sendProgress(`💾 Saved ${savedKB} KB (${percentage}% smaller)`, "success");
        }
      }
    } catch (error) {
      sendProgress(`⚠️ Lean compression failed: ${error.message}`, "error");
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }

  // Count DOM elements
  sendProgress("📊 Counting DOM elements...");
  const [elementCount] = await chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: () => {
      const countElements = (node) => {
        let count = 1;
        for (const child of node.children) {
          count += countElements(child);
        }
        return count;
      };
      return countElements(document.documentElement);
    }
  });
  sendProgress(`📝 Found ${elementCount.result.toLocaleString()} DOM elements to process...`);

  await new Promise(resolve => setTimeout(resolve, 50));

  sendProgress("🔍 Walking DOM tree (this may take a moment)...");
  const startTime = Date.now();

  const [captureResult] = await chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: async () => await window.__ui2_freeze()
  });

  sendProgress(`✅ DOM analysis complete (${((Date.now() - startTime) / 1000).toFixed(1)}s)`);

  const frozenDom = captureResult.result;

  // Restore page to original state if lean mode was applied
  if (options.leanMode && captureState.leanRestorations && captureState.leanRestorations.length > 0) {
    sendProgress("🔄 Restoring page to original state...");
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        func: (restorations) => {
          if (window.__ui2_restore_lean) {
            window.__ui2_restore_lean(restorations);
          }
        },
        args: [captureState.leanRestorations]
      });
      sendProgress("✅ Page restored to original state");
    } catch (error) {
      sendProgress(`⚠️ Failed to restore page: ${error.message}`, "error");
    }
  }

  // Add lean assets to captured resources
  if (leanAssets && leanAssets.length > 0) {
    for (const [url, data] of leanAssets) {
      const uint8Array = new Uint8Array(data);
      captureState.resources.set(url, uint8Array);
    }
  }

  return frozenDom;
}

async function buildClone(capturedData, resources, options = {}) {
  const { buildResponsiveHTML } = self;
  const { embedAssetsInHTML } = self;

  const resourceMap = new Map();
  for (const [url, data] of resources) {
    resourceMap.set(url, data);
  }

  sendProgress(`🏗️ Building HTML with ${resourceMap.size} resources...`);

  const responsiveHTML = buildResponsiveHTML(capturedData, resourceMap, {
    assetInjection: options.assetInjection || "linked",
    outputPath: "clone.html",
    applyCorrections: options.applyCorrections
  });

  let assets = new Map();

  if (options.assetInjection === "linked" || options.assetInjection === "absolute") {
    const jsFiltering = options.strictJsFiltering === false ? "relaxed" : "strict";

    if (options.assetInjection === "absolute") {
      sendProgress("🔗 Converting URLs to absolute (no asset download)...");
    } else {
      sendProgress(`📦 Processing and filtering assets (JS: ${jsFiltering} mode)...`);
    }

    const processedResult = embedAssetsInHTML(
      responsiveHTML,
      resourceMap,
      capturedData.meta.url,
      {
        assetInjection: options.assetInjection || "linked",
        outputPath: "clone.html",
        fontCss: capturedData.fontCss,
        strictJsFiltering: options.strictJsFiltering !== false,
        leanMode: options.leanMode || false
      }
    );

    if (processedResult.assets) {
      for (const [url, data] of processedResult.assets) {
        assets.set(url, data);
      }
    }

    if (processedResult.processedFontCss) {
      capturedData.fontCss = processedResult.processedFontCss;
    }

    if (options.assetInjection !== "absolute") {
      sendProgress(`📦 Prepared ${assets.size} assets for download`);
    }

    return {
      html: processedResult.html || responsiveHTML,
      assets: assets,
      assetUrlMapping: processedResult.assetUrlMapping
    };
  }

  return {
    html: responsiveHTML,
    assets: assets
  };
}

async function handleClone(message, sender) {
  const { tabId, url, options } = message;

  // Save cloning state
  await chrome.storage.local.set({
    cloningState: {
      inProgress: true,
      url: url,
      startTime: Date.now()
    }
  });

  try {
    let capturedData;

    if (options.assetInjection === "absolute") {
      sendProgress("🔍 Capturing DOM structure (no asset download)...");
      captureState = {
        isCapturing: false,
        resources: new Map(),
        tabId: tabId,
        startTime: Date.now()
      };

      capturedData = await captureSnapshot(tabId, options);
      sendProgress("📊 DOM captured, converting URLs to absolute...");
    } else {
      sendProgress("📸 Capturing page resources...");
      captureState = {
        isCapturing: true,
        resources: new Map(),
        tabId: tabId,
        startTime: Date.now()
      };

      setupNetworkCapture(tabId);
      await new Promise(resolve => setTimeout(resolve, 100));

      sendProgress("🔍 Preparing DOM analysis...");
      capturedData = await captureSnapshot(tabId, options);

      sendProgress("📊 DOM captured, processing resources...");
      sendProgress("⏳ Waiting for resources to load...");
      await waitForResources();

      sendProgress("📄 Processing stylesheets...");
      // Process stylesheets logic here

      sendProgress("🔤 Processing fonts...");
      await captureFonts(capturedData.fontCss, url);

      sendProgress("🔍 Extracting resources from CSS files...");
      await captureCSSResources();
    }

    sendProgress("🏗️ Building HTML clone...");
    sendProgress("🔧 Creating corrected version...");

    // Build corrected version (with HTML corrections)
    const correctedBuildOptions = {
      ...options,
      applyCorrections: true
    };

    const { html: correctedHtml, assets, assetUrlMapping } = await buildClone(
      capturedData,
      captureState.resources,
      correctedBuildOptions
    );

    // Build original version (without corrections)
    const originalBuildOptions = {
      ...options,
      applyCorrections: false
    };

    const { html: originalHtml } = await buildClone(
      capturedData,
      captureState.resources,
      originalBuildOptions
    );

    const finalHTML = correctedHtml;
    const assetsArray = [];

    try {
      if (assets && assets.size > 0) {
        for (const [url, data] of assets) {
          if (data) {
            assetsArray.push([url, Array.from(data)]);
          }
        }
      }
    } catch (error) {
      sendProgress(`Error processing assets: ${error.message}`, "error");
    }

    const htmlSize = (new TextEncoder()).encode(finalHTML).length;
    const totalSize = htmlSize + (assetsArray.length > 0 ?
      assetsArray.reduce((sum, [url, data]) => sum + (data ? data.length : 0), 0) : 0);

    sendProgress("✅ Clone completed!", "success");

    // Store clone data globally for download
    cloneData = {
      html: correctedHtml,
      rawHtml: originalHtml,
      correctedHtml: correctedHtml,
      originalHtml: originalHtml,
      assets: assetsArray,
      assetUrlMapping: assetUrlMapping || {},
      size: totalSize,
      url: url,
      timestamp: (new Date()).toISOString()
    };

    // Send completion message
    chrome.runtime.sendMessage({
      action: "cloneComplete",
      success: true,
      size: totalSize,
      assetCount: assetsArray.length,
      url: url,
      timestamp: (new Date()).toISOString()
    }).catch(() => {});

    // Update storage state
    await chrome.storage.local.set({
      cloningState: {
        inProgress: false,
        completed: true,
        completedAt: Date.now()
      }
    });

  } catch (error) {
    sendProgress(`❌ Error: ${error.message}`, "error");

    chrome.runtime.sendMessage({
      action: "cloneComplete",
      success: false,
      error: error.message
    }).catch(() => {});

    await chrome.storage.local.set({
      cloningState: {
        inProgress: false,
        error: error.message,
        failedAt: Date.now()
      }
    });
  } finally {
    // Clean up
    captureState = {
      isCapturing: false,
      resources: new Map(),
      tabId: null,
      startTime: null
    };
    pendingResources.clear();
  }
}

async function handleDownload(message, sender) {
  try {
    const data = cloneData;
    if (!data) {
      throw new Error("No clone data available. Please clone again.");
    }

    const { correctedHtml, originalHtml, assets, assetUrlMapping, url } = data;
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const tabId = activeTab?.id;

    if (!tabId) {
      throw new Error("No active tab found");
    }

    // Load required scripts in the content script
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: [
        "lib/jszip.min.js",
        "lib/prettier-standalone.min.js",
        "lib/prettier-html-parser.min.js"
      ]
    });

    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: ["core/template-loader.js"]
    });

    let exportFormat = message.exportFormat || "html";
    let packageData = {};
    let exportType = "HTML";

    // For now, only support HTML export since React API is disabled
    if (exportFormat === "react") {
      sendProgress("⚠️ React export not available in standalone mode", "error");
      exportFormat = "html";
    }

    // Load JSZip in content script
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: ["lib/jszip.min.js"]
    });

    const zip = new JSZip();

    // Add files to ZIP
    zip.file("clone.html", correctedHtml);
    zip.file("clone-original.html", originalHtml);

    if (assetUrlMapping && Object.keys(assetUrlMapping).length > 0) {
      const assetsJson = JSON.stringify(assetUrlMapping, null, 2);
      zip.file("assets.json", assetsJson);
    }

    if (assets && assets.length > 0) {
      for (const [filename, data] of assets) {
        zip.file(filename, new Uint8Array(data));
      }
    }

    // Add project metadata
    const metadata = {
      URL: url,
      CLONE_DATE: (new Date()).toISOString()
    };

    // Add templates if available
    if (!self.TEMPLATES || !self.processTemplate) {
      try {
        importScripts("../core/template-loader.js");
      } catch (e) {
        // Ignore template loading errors
      }
    }

    if (self.TEMPLATES && self.processTemplate) {
      if (self.TEMPLATES["package.json"]) {
        const packageJson = self.processTemplate(self.TEMPLATES["package.json"], metadata);
        zip.file("package.json", packageJson);
      }
      if (self.TEMPLATES["README.md"]) {
        const readme = self.processTemplate(self.TEMPLATES["README.md"], metadata);
        zip.file("README.md", readme);
      }
      if (self.TEMPLATES[".gitignore"]) {
        zip.file(".gitignore", self.TEMPLATES[".gitignore"]);
      }
    }

    // Generate ZIP file
    const zipBase64 = await zip.generateAsync({
      type: "base64",
      compression: "DEFLATE",
      compressionOptions: { level: 6 }
    });

    // Create filename
    const timestamp = (new Date()).toISOString().replace(/[:.]/g, "-").slice(0, -5);
    const hostname = new URL(url).hostname.replace(/^www\./, "").replace(/\./g, "_");
    const filename = `${hostname}_clone_${timestamp}.zip`;

    // Trigger download in content script
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: (base64Data, downloadFilename) => {
        try {
          const binaryString = atob(base64Data);
          const bytes = new Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          const uint8Array = new Uint8Array(bytes);
          const blob = new Blob([uint8Array], { type: "application/zip" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = downloadFilename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          return { success: true };
        } catch (error) {
          return { success: false, error: error.message };
        }
      },
      args: [zipBase64, filename]
    });

    if (!result?.result?.success) {
      throw new Error(result?.result?.error || "Download failed in tab context");
    }

    chrome.runtime.sendMessage({
      action: "downloadComplete",
      success: true
    }).catch(() => {});

  } catch (error) {
    chrome.runtime.sendMessage({
      action: "downloadComplete",
      success: false,
      error: error.message
    }).catch(() => {});
  }
}

// Message handler
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "startClone") {
    handleClone(message, sender);
    sendResponse({ started: true });
    return false;
  } else if (message.action === "downloadClone") {
    handleDownload(message, sender);
    sendResponse({ started: true });
    return false;
  } else if (message.action === "progress") {
    sendProgress(message.message, message.type);
    return false;
  }

  // Handle other messages with disabled responses
  const disabledActions = ["startAuth", "checkAuth", "logout"];
  if (disabledActions.includes(message.action)) {
    sendResponse({
      success: false,
      error: "Authentication is disabled in standalone mode"
    });
    return false;
  }

  return false;
});