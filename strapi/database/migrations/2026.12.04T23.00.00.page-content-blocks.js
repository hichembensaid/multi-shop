'use strict';

// Strapi discovers JavaScript migrations in the source database directory.
const { pageContentToBlocks } = require('../../dist/src/utils/page-content');

module.exports = {
  async up(knex) {
    if (!(await knex.schema.hasTable('pages'))) return;
    const pages = await knex('pages').select('id', 'content');
    for (const page of pages) {
      if (page.content === null || Array.isArray(page.content)) continue;
      // Keep already converted JSON intact when restoring an existing database.
      if (page.content.trimStart().startsWith('[')) {
        try {
          if (Array.isArray(JSON.parse(page.content))) continue;
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error;
        }
      }
      await knex('pages').where({ id: page.id }).update({
        content: JSON.stringify(pageContentToBlocks(page.content)),
      });
    }
  },
};
