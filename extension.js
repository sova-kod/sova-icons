'use strict';

const path = require('node:path');
const vscode = require('vscode');

const { ICON_NAMES, installIcons } = require('./lib/install');

const MATERIAL_ICON_THEME_ID = 'PKief.material-icon-theme';
const STATE_KEY = 'sova-icons.installedVersion';
const TARGET_FOLDER = 'icons';

const SNIPPET = [
  '"material-icon-theme.files.associations": {',
  '  "*.код": "../../icons/sova-kod",',
  '  "*.сайт": "../../icons/sova-site"',
  '}',
].join('\n');

let installQueue = Promise.resolve();

/**
 * @param {vscode.ExtensionContext} context
 * @param {{ force?: boolean }} [options]
 */
function enqueueInstall(context, options = {}) {
  const run = () => copyIcons(context, options);
  const task = installQueue.then(run, run);

  installQueue = task.then(
    () => undefined,
    () => undefined
  );

  return task;
}

/**
 * @param {vscode.ExtensionContext} context
 * @param {{ force?: boolean }} [options]
 */
async function copyIcons(context, { force = false } = {}) {
  const materialIcons = vscode.extensions.getExtension(MATERIAL_ICON_THEME_ID);

  if (!materialIcons) {
    return { status: 'missing-theme' };
  }

  const materialIconsPath =
    materialIcons.extensionPath ||
    (materialIcons.extensionUri && materialIcons.extensionUri.fsPath);

  if (!materialIconsPath) {
    return { status: 'missing-theme' };
  }

  // Material Icon Theme looks for custom icons in the extensions directory,
  // next to its own (versioned) extension folder.
  const targetDir = path.join(path.dirname(materialIconsPath), TARGET_FOLDER);
  const version = context.extension.packageJSON.version;
  const previousVersion = context.globalState.get(STATE_KEY);
  const shouldForce = force || previousVersion !== version;

  const result = await installIcons({
    sourceDir: path.join(context.extensionPath, 'icons'),
    targetDir,
    iconNames: ICON_NAMES,
    force: shouldForce,
  });

  await context.globalState.update(STATE_KEY, version);

  return {
    status: 'ok',
    ...result,
    targetDir,
    firstInstall: previousVersion === undefined,
  };
}

/**
 * @param {unknown} error
 */
function reportError(error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error('[sova-icons]', error);
  void vscode.window.showErrorMessage(
    `Сова Иконки: не удалось установить иконки. ${message}`
  );
}

async function showMissingTheme() {
  const action = 'Установить Material Icon Theme';
  const selected = await vscode.window.showErrorMessage(
    'Сова Иконки: не найдена Material Icon Theme. Без неё иконки не отображаются.',
    action
  );

  if (selected === action) {
    await vscode.env.openExternal(
      vscode.Uri.parse(
        'https://marketplace.visualstudio.com/items?itemName=PKief.material-icon-theme'
      )
    );
  }
}

/**
 * @param {vscode.ExtensionContext} context
 * @param {{ targetDir: string, copied: string[], overwritten: string[] }} result
 */
async function showInstallResult(context, result) {
  const installed = result.copied.length + result.overwritten.length;
  const message =
    installed > 0
      ? `Сова Иконки: иконки установлены в ${result.targetDir}. Осталось добавить настройки в settings.json.`
      : 'Сова Иконки: иконки уже на месте. Добавьте настройки в settings.json.';

  const action = await vscode.window.showInformationMessage(
    message,
    'Скопировать сниппет',
    'Открыть README'
  );

  if (action === 'Скопировать сниппет') {
    await vscode.env.clipboard.writeText(SNIPPET);
    void vscode.window.showInformationMessage(
      'Сниппет скопирован. Вставьте его в settings.json. Если material-icon-theme.files.associations уже есть, добавьте две строки в существующий объект.'
    );
  } else if (action === 'Открыть README') {
    const readmeUri = vscode.Uri.joinPath(context.extensionUri, 'README.md');
    await vscode.commands.executeCommand('markdown.showPreview', readmeUri);
  }
}

/**
 * Shows the setup notification only for the first successful installation.
 *
 * @param {vscode.ExtensionContext} context
 * @param {{ status: string, firstInstall?: boolean }} result
 */
function notifyFirstInstall(context, result) {
  if (result.status === 'ok' && result.firstInstall) {
    return showInstallResult(context, result);
  }
  return undefined;
}

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('sova-icons.install', async () => {
      try {
        const result = await enqueueInstall(context, { force: true });

        if (result.status === 'missing-theme') {
          await showMissingTheme();
          return;
        }

        await showInstallResult(context, result);
      } catch (error) {
        reportError(error);
      }
    }),
    vscode.extensions.onDidChange(() => {
      enqueueInstall(context)
        .then((result) => notifyFirstInstall(context, result))
        .catch(reportError);
    })
  );

  enqueueInstall(context)
    .then((result) => notifyFirstInstall(context, result))
    .catch(reportError);
}

function deactivate() { }

module.exports = {
  activate,
  deactivate,
};
