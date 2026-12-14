export default {
  routes: [
    {
      method: 'GET',
      path: '/manage/home',
      handler: 'api::home.home.manageFind',
      config: { auth: { scope: ['api::home.home.manageFind'] } },
    },
    {
      method: 'PUT',
      path: '/manage/home',
      handler: 'api::home.home.manageUpdate',
      config: { auth: { scope: ['api::home.home.manageUpdate'] } },
    },
    {
      method: 'POST',
      path: '/manage/home/publish',
      handler: 'api::home.home.publish',
      config: { auth: { scope: ['api::home.home.publish'] } },
    },
    {
      method: 'GET',
      path: '/home',
      handler: 'api::home.home.find',
      config: { auth: false },
    },
  ],
};
