const { app, BrowserWindow } = require('electron');
app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1280, height: 800, autoHideMenuBar: true,
    webPreferences: { nodeIntegration: true, contextIsolation: false, webviewTag: true }
  });
  win.maximize(); win.loadFile('index.html');
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
