import {defineConfig} from '@playwright/test'
const executablePath=process.env.ZHIXING_CHROMIUM
const baseURL='http://127.0.0.1:'+(process.env.ZHIXING_TEST_PORT||4175)+'/zhixing/'
export default defineConfig({
  testDir:'./tests/e2e',
  fullyParallel:false, workers:1, timeout:60000,
  outputDir:process.env.ZHIXING_TEST_RESULTS||'test-results',
  reporter:'list',
  use:{baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true,actionTimeout:12000,
    launchOptions:executablePath?{executablePath}:undefined, trace:'retain-on-failure'},
  webServer:{command:'node scripts/serve-test.mjs',url:baseURL,reuseExistingServer:false},
})
