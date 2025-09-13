document.addEventListener('DOMContentLoaded', () => {
  // DOM元素
  const tabBar = document.getElementById('tabBar');
  const contentArea = document.getElementById('contentArea');
  const newTabBtn = document.getElementById('newTabBtn');
  
  // 状态管理
  let tabs = [];
  let activeTabId = null;
  let currentWindowId = null;
  let isDraggingTab = false;
  let draggedTabId = null;
  let dragStartY = 0;
  let dragThumbnail = null;
  let isDraggingWindow = false;
  
  // 初始化标签管理器
  function initTabManager() {
    // 监听初始化标签事件
    window.electronAPI.onInitTabs((event, initialTabs, windowId) => {
      tabs = initialTabs;
      currentWindowId = windowId;
      
      if (tabs.length > 0) {
        activeTabId = tabs[0].id;
        renderTabs();
      }
    });
    
    // 监听添加标签事件
    window.electronAPI.onAddTab((event, tabData) => {
      tabs.push(tabData);
      if (!activeTabId) {
        activeTabId = tabData.id;
      }
      renderTabs();
    });
    
    // 监听移除标签事件
    window.electronAPI.onRemoveTab((event, tabId) => {
      tabs = tabs.filter(tab => tab.id !== tabId);
      
      if (activeTabId === tabId && tabs.length > 0) {
        activeTabId = tabs[0].id;
      } else if (tabs.length === 0) {
        activeTabId = null;
      }
      
      renderTabs();
    });
    
    // 监听标签重新排序事件
    window.electronAPI.onTabsReordered((event, orderedTabIds) => {
      // 按照新的顺序重新排列标签
      const newOrder = [];
      orderedTabIds.forEach(id => {
        const tab = tabs.find(t => t.id === id);
        if (tab) newOrder.push(tab);
      });
      
      // 添加剩余的标签（如果有）
      tabs.forEach(tab => {
        if (!orderedTabIds.includes(tab.id)) {
          newOrder.push(tab);
        }
      });
      
      tabs = newOrder;
      renderTabs();
    });
    
    // 初始化拖拽排序
    initDragAndDrop();
    
    // 绑定新建标签按钮事件
    newTabBtn.addEventListener('click', createNewTab);
  }
  
  // 渲染标签和内容
  function renderTabs() {
    // 清空现有标签（保留新建按钮）
    while (tabBar.children.length > 1) {
      tabBar.removeChild(tabBar.firstChild);
    }
    
    // 清空内容区域
    contentArea.innerHTML = '';
    
    // 渲染标签和内容
    tabs.forEach(tab => {
      // 创建标签元素
      const tabElement = document.createElement('div');
      tabElement.className = `tab ${activeTabId === tab.id ? 'active' : ''}`;
      tabElement.dataset.tabId = tab.id;
      tabElement.innerHTML = `
        <span class="tab-title">${tab.title}</span>
        <button class="tab-close">×</button>
      `;
      
      // 插入到新建按钮前面
      tabBar.insertBefore(tabElement, newTabBtn);
      
      // 绑定标签点击事件
      tabElement.addEventListener('click', (e) => {
        // 点击关闭按钮不切换标签
        if (!e.target.classList.contains('tab-close')) {
          activeTabId = tab.id;
          renderTabs();
        }
      });
      
      // 绑定关闭按钮事件
      const closeBtn = tabElement.querySelector('.tab-close');
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.electronAPI.removeTab(tab.id);
      });
      
      // 创建内容元素
      const contentElement = document.createElement('div');
      contentElement.className = `tab-content ${activeTabId === tab.id ? 'active' : ''}`;
      contentElement.dataset.tabId = tab.id;
      contentElement.innerHTML = tab.content;
      contentArea.appendChild(contentElement);
    });
  }
  
  // 创建新标签
  function createNewTab() {
    const newTab = {
      id: `tab-${Date.now()}`,
      title: `新标签页 ${tabs.length + 1}`,
      content: `这是第 ${tabs.length + 1} 个标签页的内容`
    };
    
    window.electronAPI.addTabToMain(newTab);
  }
  
  // 初始化拖拽功能
  function initDragAndDrop() {
    // 使用SortableJS初始化水平拖拽排序
    const sortable = new Sortable(tabBar, {
      animation: 150,
      handle: '.tab',
      filter: '.new-tab-btn', // 排除新建按钮
      ghostClass: 'sortable-ghost',
      
      // 开始拖拽
      onStart: (evt) => {
        if (evt.item.classList.contains('tab')) {
          isDraggingTab = true;
          draggedTabId = evt.item.dataset.tabId;
          dragStartY = evt.originalEvent.clientY;
        }
      },
      
      // 结束拖拽
      onEnd: (evt) => {
        if (evt.item.classList.contains('tab')) {
          // 获取排序后的标签ID列表
          const orderedTabIds = Array.from(tabBar.querySelectorAll('.tab'))
            .map(tab => tab.dataset.tabId);
          
          // 通知主进程标签已重新排序
          window.electronAPI.reorderTabs(orderedTabIds);
        }
        
        isDraggingTab = false;
        draggedTabId = null;
        
        // 移除缩略图（如果存在）
        if (dragThumbnail && document.body.contains(dragThumbnail)) {
          document.body.removeChild(dragThumbnail);
          dragThumbnail = null;
        }
      }
    });
    
    // 监听鼠标移动，处理上下拖拽创建新窗口
    document.addEventListener('mousemove', async (e) => {
      if (!isDraggingTab || !draggedTabId) return;
      
      const draggedTab = tabs.find(tab => tab.id === draggedTabId);
      if (!draggedTab) return;
      
      // 计算垂直方向拖拽距离
      const deltaY = Math.abs(e.clientY - dragStartY);
      
      // 如果垂直拖拽超过阈值，显示缩略图
      if (deltaY > 30) {
        if (!dragThumbnail) {
          // 找到被拖拽的标签元素
          const tabElement = document.querySelector(`.tab[data-tab-id="${draggedTabId}"]`);
          if (tabElement) {
            // 创建标签缩略图
            const canvas = await html2canvas(tabElement);
            dragThumbnail = document.createElement('img');
            dragThumbnail.src = canvas.toDataURL();
            dragThumbnail.className = 'drag-thumbnail';
            dragThumbnail.style.width = `${tabElement.offsetWidth}px`;
            dragThumbnail.style.height = `${tabElement.offsetHeight}px`;
            document.body.appendChild(dragThumbnail);
          }
        }
        
        // 更新缩略图位置
        if (dragThumbnail) {
          dragThumbnail.style.left = `${e.clientX - dragThumbnail.offsetWidth / 2}px`;
          dragThumbnail.style.top = `${e.clientY - dragThumbnail.offsetHeight / 2}px`;
        }
        
        // 检查是否可以合并到其他窗口
        const canMerge = await window.electronAPI.checkMergePossible(
          currentWindowId, 
          e.screenX, 
          e.screenY
        );
        
        // 高亮标签栏表示可以合并
        if (canMerge) {
          tabBar.classList.add('drag-over');
        } else {
          tabBar.classList.remove('drag-over');
        }
      } else {
        tabBar.classList.remove('drag-over');
      }
    });
    
    // 监听鼠标释放，处理窗口分离或合并
    document.addEventListener('mouseup', async (e) => {
      if (!isDraggingTab || !draggedTabId) return;
      
      // 移除缩略图
      if (dragThumbnail && document.body.contains(dragThumbnail)) {
        document.body.removeChild(dragThumbnail);
        dragThumbnail = null;
      }
      
      // 计算垂直拖拽距离
      const deltaY = Math.abs(e.clientY - dragStartY);
      
      if (deltaY > 30) {
        // 检查是否可以合并到主窗口
        const canMerge = await window.electronAPI.checkMergePossible(
          currentWindowId, 
          e.screenX, 
          e.screenY
        );
        
        if (canMerge) {
          // 如果可以合并，将标签添加回主窗口
          const draggedTab = tabs.find(tab => tab.id === draggedTabId);
          if (draggedTab) {
            // 从当前窗口移除标签
            window.electronAPI.removeTab(draggedTabId);
            // 添加到主窗口
            window.electronAPI.addTabToMain(draggedTab);
          }
        } else {
          // 否则创建新窗口
          const draggedTab = tabs.find(tab => tab.id === draggedTabId);
          if (draggedTab) {
            // 创建新窗口
            window.electronAPI.createNewWindow(draggedTab);
            // 从当前窗口移除标签
            window.electronAPI.removeTab(draggedTabId);
          }
        }
      }
      
      // 重置状态
      isDraggingTab = false;
      draggedTabId = null;
      tabBar.classList.remove('drag-over');
    });
  }
  
  // 启动标签管理器
  initTabManager();
});
    