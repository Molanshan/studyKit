const { contextBridge, ipcRenderer } = require('electron')

// 只暴露一个写文件方法给页面，用于把 JSON 备份直接存到系统「下载」目录
contextBridge.exposeInMainWorld('TiKitDesktop', {
  saveDownload: (fileName, base64Data) => ipcRenderer.invoke('tikit:save-download', fileName, base64Data),
})
