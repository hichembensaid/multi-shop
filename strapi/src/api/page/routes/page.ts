export default {
  routes: [
    {
      method: 'GET',
      path: '/manage/pages',
      handler: 'api::page.page.manageFind',
      config: { auth: { scope: ['api::page.page.update'] } }
    },
    {
      method: 'GET',
      path: '/manage/pages/:id',
      handler: 'api::page.page.manageFindOne',
      config: { auth: { scope: ['api::page.page.update'] } }
    },
    {
      method: 'GET',
      path: '/manage/page-blocks',
      handler: 'api::page.page.blocks',
      config: { auth: { scope: ['api::page.page.update'] } }
    },
    {
      method: 'GET',
      path: '/manage/navigation',
      handler: 'api::page.page.manageNavigation',
      config: { auth: { scope: ['api::page.page.update'] } }
    },
    {
      method: 'PUT',
      path: '/manage/navigation',
      handler: 'api::page.page.saveNavigation',
      config: { auth: { scope: ['api::page.page.update'] } }
    },
    {
      method: 'GET',
      path: '/navigation',
      handler: 'api::page.page.menu',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/pages',
      handler: 'api::page.page.find',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/pages/navigation',
      handler: 'api::page.page.navigation',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/pages/:id',
      handler: 'api::page.page.findOne',
      config: { auth: false }
    },
    {
      method: 'POST',
      path: '/pages',
      handler: 'api::page.page.create',
      config: { auth: {} }
    },
    {
      method: 'PUT',
      path: '/pages/:id',
      handler: 'api::page.page.update',
      config: { auth: {} }
    },
    {
      method: 'DELETE',
      path: '/pages/:id',
      handler: 'api::page.page.delete',
      config: { auth: {} }
    }
  ]
};
