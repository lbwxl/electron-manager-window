const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('path');

// 存储所有打开的窗口
let windows = [];
// 存储所有标签页数据
let allTabs = [];

// 创建窗口函数
function createWindow(tabData = null, windowId = null) {
  // 获取屏幕尺寸用于窗口定位
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  
  // 生成唯一窗口ID
  const winId = windowId || Date.now().toString();
  
  // 创建窗口
  const mainWindow = new BrowserWindow({
    width: Math.floor(width * 0.8),
    height: Math.floor(height * 0.8),
    x: Math.floor(width * 0.1),
    y: Math.floor(height * 0.1) + (windows.length * 30), // 错开显示新窗口
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    titleBarStyle: 'hidden', // 隐藏默认标题栏，使用自定义标题栏
    ...(process.platform !== 'darwin' ? { titleBarOverlay: true } : {})
  });

  // 存储窗口信息
  windows.push({
    id: winId,
    window: mainWindow
  });

  // 加载HTML文件
  mainWindow.loadFile('index.html');

  // 窗口准备好后发送初始化数据
  mainWindow.webContents.on('did-finish-load', () => {
    // 如果有指定的标签数据，只加载该标签
    if (tabData) {
      // 从全局标签列表中移除该标签
      const tabIndex = allTabs.findIndex(t => t.id === tabData.id);
      if (tabIndex !== -1) {
        allTabs.splice(tabIndex, 1);
      }
      
      // 向新窗口发送其应包含的标签
      mainWindow.webContents.send('init-tabs', [tabData], winId);
    } else {
      // 如果是主窗口且没有标签，创建一个默认标签
      if (allTabs.length === 0) {
        const defaultTab = {
          id: `tab-${Date.now()}`,
          title: '新标签页',
          content: '这是一个新标签页'
        };
        allTabs.push(defaultTab);
      }
      
      // 向主窗口发送所有标签
      mainWindow.webContents.send('init-tabs', allTabs, winId);
    }
  });

  // 窗口关闭时从列表中移除
  mainWindow.on('closed', () => {
    windows = windows.filter(w => w.id !== winId);
  });

  return mainWindow;
}

// 当Electron初始化完成后创建窗口
app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 所有窗口关闭时退出应用
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// IPC事件处理

// 创建新窗口
ipcMain.on('create-new-window', (event, tabData) => {
  createWindow(tabData);
});

// 添加新标签到主窗口
ipcMain.on('add-tab-to-main', (event, tabData) => {
  // 将标签添加到全局列表
  allTabs.push(tabData);
  
  // 发送到所有窗口，让主窗口添加标签
  windows.forEach(winInfo => {
    winInfo.window.webContents.send('add-tab', tabData);
  });
});

// 移除标签
ipcMain.on('remove-tab', (event, tabId) => {
  // 从全局列表中移除标签
  allTabs = allTabs.filter(tab => tab.id !== tabId);
  
  // 通知所有窗口更新标签
  windows.forEach(winInfo => {
    winInfo.window.webContents.send('remove-tab', tabId);
  });
});

// 重新排序标签
ipcMain.on('reorder-tabs', (event, orderedTabIds) => {
  // 按照新的顺序重新排列全局标签列表
  const newOrder = [];
  orderedTabIds.forEach(id => {
    const tab = allTabs.find(t => t.id === id);
    if (tab) newOrder.push(tab);
  });
  
  // 添加剩余的标签（如果有）
  allTabs.forEach(tab => {
    if (!orderedTabIds.includes(tab.id)) {
      newOrder.push(tab);
    }
  });
  
  allTabs = newOrder;
  
  // 通知所有窗口标签已重新排序
  windows.forEach(winInfo => {
    winInfo.window.webContents.send('tabs-reordered', orderedTabIds);
  });
});

// 检查窗口是否可以合并
ipcMain.on('check-merge-possible', (event, windowId, x, y) => {
  // 获取主窗口的位置和尺寸
  const mainWindowInfo = windows.find(w => w.id === windows[0].id);
  if (!mainWindowInfo) return;
  
  const mainWindow = mainWindowInfo.window;
  const mainBounds = mainWindow.getBounds();
  
  // 检查鼠标位置是否在主窗口的标签区域内
  const isInTabArea = (
    x >= mainBounds.x &&
    x <= mainBounds.x + mainBounds.width &&
    y >= mainBounds.y &&
    y <= mainBounds.y + 40 // 假设标签栏高度为40px
  );
  
  // 发送结果回渲染进程
  event.reply('merge-possible-result', isInTabArea);
});
    