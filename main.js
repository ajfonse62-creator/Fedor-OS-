const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const { execSync } = require('child_process');

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webviewTag: true
    }
  });

  win.maximize();
  win.loadFile('index.html');
});

// Проверка реальных дисков и подключённых USB-флешек
ipcMain.handle('get-drives', () => {
  try {
    if (process.platform === 'win32') {
      const out = execSync('wmic logicaldisk get caption,volumename,drivetype', { encoding: 'utf8' });
      const lines = out.split('\n').slice(1).filter(l => l.trim());
      return lines.map(line => {
        const parts = line.trim().split(/\s+/);
        const caption = parts[0];
        const type = parts[parts.length - 1];
        const name = parts.slice(1, -1).join(' ') || (type === '2' ? 'USB Флешка' : 'Локальный диск');
        return { letter: caption, name, isUsb: type === '2' };
      });
    }
  } catch (e) {}
  return [{ letter: 'C:', name: 'Система FEDOR / OS', isUsb: false }];
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
