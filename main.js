const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { execSync } = require('child_process');
const path = require('path');

let mainWin = null;

app.whenReady().then(() => {
  mainWin = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      webviewTag: true
    }
  });

  mainWin.maximize();
  mainWin.loadFile('index.html');

  // Разрешаем скачивание файлов с любых сайтов (включая встроенный Google и WPS)
  mainWin.webContents.session.on('will-download', (event, item) => {
    const fileName = item.getFilename();
    const totalBytes = item.getTotalBytes();

    // Показываем диалог выбора места сохранения (можно выбрать диск или флешку)
    const savePath = dialog.showSaveDialogSync(mainWin, {
      title: 'Сохранить файл в FEDOR / OS',
      defaultPath: path.join(app.getPath('downloads'), fileName)
    });

    if (!savePath) {
      item.cancel();
      return;
    }

    item.setSavePath(savePath);

    item.on('updated', (e, state) => {
      if (state === 'progressing' && !item.isPaused()) {
        const received = item.getReceivedBytes();
        const percent = totalBytes > 0 ? Math.round((received / totalBytes) * 100) : 0;
        mainWin.webContents.send('download-progress', {
          name: fileName,
          percent,
          path: savePath,
          done: false
        });
      }
    });

    item.once('done', (e, state) => {
      mainWin.webContents.send('download-progress', {
        name: fileName,
        percent: state === 'completed' ? 100 : 0,
        path: savePath,
        done: true,
        state
      });
    });
  });
});

// Запуск или открытие скачанного файла
ipcMain.on('open-downloaded-file', (event, filePath) => {
  shell.openPath(filePath);
});

// Чтение дисков, USB-флешек и их объёма памяти
ipcMain.handle('get-drives', () => {
  try {
    if (process.platform === 'win32') {
      const out = execSync('wmic logicaldisk get caption,volumename,drivetype,size,freespace', { encoding: 'utf8' });
      const lines = out.split('\n').slice(1).filter(l => l.trim());
      return lines.map(line => {
        const parts = line.trim().split(/\s+/);
        const caption = parts[0];
        const driveType = parts[1];
        const freeBytes = Number(parts[2]) || 0;
        const sizeBytes = Number(parts[3]) || 0;
        const name = parts.slice(4).join(' ') || (driveType === '2' ? 'USB Флешка' : 'Локальный диск');

        const totalGB = (sizeBytes / (1024 ** 3)).toFixed(1);
        const freeGB = (freeBytes / (1024 ** 3)).toFixed(1);
        const percent = sizeBytes > 0 ? Math.round(((sizeBytes - freeBytes) / sizeBytes) * 100) : 0;

        return { letter: caption, name, isUsb: driveType === '2', totalGB, freeGB, percent };
      });
    }
  } catch (e) {}
  return [{ letter: 'C:', name: 'FEDOR / OS System', isUsb: false, totalGB: '256.0', freeGB: '214.8', percent: 16 }];
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
