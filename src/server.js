const config = require('./config'); // .env файлын ең бірінші жүктейміз
const app = require('./app');

app.listen(config.port, () => {
  console.log(`Онлайн курс платформасы іске қосылды: http://localhost:${config.port}`);
  console.log(`Swagger (OpenAPI) құжаттамасы:      http://localhost:${config.port}/api-docs`);
});
