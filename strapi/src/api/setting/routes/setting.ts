export default {
  routes: [
    {
      method: 'GET',
      path: '/setting',
      handler: 'api::setting.setting.find',
      config: { auth: false }
    },
    {
      method: 'PUT',
      path: '/setting',
      handler: 'api::setting.setting.update',
      config: { auth: {} }
    }
  ]
};
