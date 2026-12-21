'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ICON_NAMES = ['sova-kod', 'sova-site'];

/**
 * @param {string} value
 * @returns {string}
 */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Matches both the plain file name and the hash suffix that Material Icon
 * Theme adds to custom icons when its own settings differ from the defaults.
 *
 * @param {string} name
 * @returns {RegExp}
 */
function iconVariantPattern(name) {
  return new RegExp(`^${escapeRegExp(name)}(?:~-?\\d+)?\\.svg$`, 'i');
}

/**
 * @param {string} targetDir
 * @param {string} name
 * @returns {Promise<string[]>}
 */
async function findIconVariants(targetDir, name) {
  let entries;

  try {
    entries = await fs.promises.readdir(targetDir, { withFileTypes: true });
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }

  const pattern = iconVariantPattern(name);

  return entries
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => path.join(targetDir, entry.name));
}

/**
 * Copies the packaged SVG files into the directory used by Material Icon
 * Theme for custom icons.
 *
 * Existing files are left alone unless `force` is set. This is important
 * because Material Icon Theme may have renamed them with a settings hash.
 *
 * @param {object} options
 * @param {string} options.sourceDir
 * @param {string} options.targetDir
 * @param {string[]} [options.iconNames]
 * @param {boolean} [options.force]
 * @returns {Promise<{copied: string[], skipped: string[], overwritten: string[]}>}
 */
async function installIcons({
  sourceDir,
  targetDir,
  iconNames = ICON_NAMES,
  force = false,
}) {
  await fs.promises.mkdir(targetDir, { recursive: true });

  const result = {
    copied: [],
    skipped: [],
    overwritten: [],
  };

  for (const name of iconNames) {
    const source = path.join(sourceDir, `${name}.svg`);
    await fs.promises.access(source, fs.constants.R_OK);

    const variants = await findIconVariants(targetDir, name);

    if (variants.length === 0) {
      const destination = path.join(targetDir, `${name}.svg`);
      await fs.promises.copyFile(source, destination);
      result.copied.push(destination);
      continue;
    }

    if (!force) {
      result.skipped.push(...variants);
      continue;
    }

    for (const variant of variants) {
      await fs.promises.copyFile(source, variant);
      result.overwritten.push(variant);
    }
  }

  return result;
}

module.exports = {
  ICON_NAMES,
  findIconVariants,
  iconVariantPattern,
  installIcons,
};
