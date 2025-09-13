const { contextBridge, ipcRenderer } = require('electron');

// 向渲染进程暴露安全的API
contextBridge.exposeInMainWorld('electronAPI', {
  // 标签相关
  onInitTabs: (callback) => ipcRenderer.on('init-tabs', callback),
  onAddTab: (callback) => ipcRenderer.on('add-tab', callback),
  onRemoveTab: (callback) => ipcRenderer.on('remove-tab', callback),
  onTabsReordered: (callback) => ipcRenderer.on('tabs-reordered', callback),
  
  // 窗口相关
  createNewWindow: (tabData) => ipcRenderer.send('create-new-window', tabData),
  addTabToMain: (tabData) => ipcRenderer.send('add-tab-to-main', tabData),
  removeTab: (tabId) => ipcRenderer.send('remove-tab', tabId),
  reorderTabs: (orderedTabIds) => ipcRenderer.send('reorder-tabs', orderedTabIds),
  
  // 合并窗口相关
  checkMergePossible: (windowId, x, y) => {
    return new Promise(resolve => {
      ipcRenderer.send('check-merge-possible', windowId, x, y);
      ipcRenderer.once('merge-possible-result', (event, result) => {
        resolve(result);
      });
    });
  },
  
  // 获取屏幕信息
  getScreenBounds: () => {
    return ipcRenderer.invoke('get-screen-bounds');
  }
});
    