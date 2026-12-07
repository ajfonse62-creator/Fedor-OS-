const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

let mainWin = null;
const fedorDir = 'C:\\FedorOS_Files';

app.whenReady().then(() => {
  try {
    if (!fs.existsSync(fedorDir)) fs.mkdirSync(fedorDir, { recursive: true });
  } catch (e) {}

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

  // Скачивание файлов и игр с любых сайтов прямо в FEDOR / OS
  mainWin.webContents.session.on('will-download', (event, item) => {
    const fileName = item.getFilename();
    const totalBytes = item.getTotalBytes();
    const defaultFolder = fs.existsSync(fedorDir) ? fedorDir : app.getPath('downloads');

    const savePath = dialog.showSaveDialogSync(mainWin, {
      title: 'Сохранить в FEDOR / OS',
      defaultPath: path.join(defaultFolder, fileName)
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

// Асинхронное чтение дисков, USB-флешек и их объёма памяти (без зависаний)
ipcMain.handle('get-drives', () => {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      return resolve([{ letter: 'C:', name: 'FEDOR / OS System', isUsb: false, totalGB: '256.0', freeGB: '214.8', percent: 16 }]);
    }

    const cmd = 'powershell -NoProfile -Command "Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,VolumeName,DriveType,Size,FreeSpace | ConvertTo-Json"';
    exec(cmd, { encoding: 'utf8' }, (err, out) => {
      if (err || !out) {
        return resolve([{ letter: 'C:', name: 'FEDOR / OS System', isUsb: false, totalGB: '256.0', freeGB: '214.8', percent: 16 }]);
      }
      try {
        const parsed = JSON.parse(out);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        resolve(list.filter(d => d && d.DeviceID).map(d => {
          const sizeBytes = Number(d.Size) || 0;
          const freeBytes = Number(d.FreeSpace) || 0;
          const totalGB = (sizeBytes / (1024 ** 3)).toFixed(1);
          const freeGB = (freeBytes / (1024 ** 3)).toFixed(1);
          const percent = sizeBytes > 0 ? Math.round(((sizeBytes - freeBytes) / sizeBytes) * 100) : 0;

          return {
            letter: d.DeviceID,
            name: d.VolumeName || (d.DriveType === 2 ? 'USB Флешка' : 'Локальный диск'),
            isUsb: d.DriveType === 2,
            totalGB,
            freeGB,
            percent
          };
        }));
      } catch (e) {
        resolve([{ letter: 'C:', name: 'FEDOR / OS System', isUsb: false, totalGB: '256.0', freeGB: '214.8', percent: 16 }]);
      }
    });
  });
});

// Чтение реальных папок и файлов на диске C: или на USB-флешке
ipcMain.handle('read-dir', async (event, dirPath) => {
  try {
    const items = await fs.promises.readdir(dirPath, { withFileTypes: true });
    return items.map(item => ({
      name: item.name,
      isDir: item.isDirectory(),
      fullPath: path.join(dirPath, item.name)
    })).sort((a, b) => Number(b.isDir) - Number(a.isDir)).slice(0, 120);
  } catch (e) {
    return { error: e.message };
  }
});

// Чтение текстового файла для открытия в Word или Код-Студии FEDOR / OS
ipcMain.handle('read-file-content', async (event, filePath) => {
  try {
    return await fs.promises.readFile(filePath, 'utf8');
  } catch (e) {
    return null;
  }
});

// Запуск исполняемых файлов и программ
ipcMain.on('open-real-file', (event, filePath) => {
  shell.openPath(filePath);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
