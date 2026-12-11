// Lets node:test import the app's extensionless ES imports ("../config/serverUrl") like Vite does.
import { register } from 'node:module';
register('./resolve-hook.mjs', import.meta.url);
