export default {
  routes: [
    {
      method: 'GET',
      path: '/setting',
      handler: 'api::setting.setting.find',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/site-theme',
      handler: 'api::setting.setting.theme',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/site-styles',
      handler: 'api::setting.setting.styles',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/layout',
      handler: 'api::setting.setting.layout',
      config: { auth: false }
    },
    {
      method: 'GET',
      path: '/manage/layout',
      handler: 'api::setting.setting.manageLayout',
      config: { auth: { scope: ['api::setting.setting.update'] } }
    },
    {
      method: 'PUT',
      path: '/manage/layout',
      handler: 'api::setting.setting.saveLayout',
      config: { auth: { scope: ['api::setting.setting.update'] } }
    },
    {
      method: 'PUT',
      path: '/setting',
      handler: 'api::setting.setting.update',
      config: { auth: {} }
    }
  ]
};
