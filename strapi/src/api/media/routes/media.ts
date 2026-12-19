export default {
  routes: [
    {
      method: 'GET',
      path: '/manage/media',
      handler: 'api::media.media.manageFind',
      config: { auth: { scope: ['api::media.media.manageFind'] } },
    },
    {
      method: 'DELETE',
      path: '/manage/media/:id',
      handler: 'api::media.media.manageDelete',
      config: { auth: { scope: ['api::media.media.manageDelete'] } },
    },
  ],
};
