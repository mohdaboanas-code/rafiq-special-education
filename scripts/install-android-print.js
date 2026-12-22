'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const capacitor = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
const packagePath = capacitor.appId.replaceAll('.', path.sep);
const javaDirectory = path.join(root, 'android', 'app', 'src', 'main', 'java', packagePath);
const pluginSource = fs.readFileSync(path.join(root, 'native', 'android', 'RafiqPrintPlugin.java'), 'utf8')
  .replace(/^package [^;]+;/m, `package ${capacitor.appId};`);

fs.mkdirSync(javaDirectory, { recursive: true });
fs.writeFileSync(path.join(javaDirectory, 'RafiqPrintPlugin.java'), pluginSource);

const mainActivity = path.join(javaDirectory, 'MainActivity');
if (fs.existsSync(`${mainActivity}.kt`)) {
  fs.writeFileSync(`${mainActivity}.kt`, `package ${capacitor.appId}

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        registerPlugin(RafiqPrintPlugin::class.java)
    }
}
`);
} else if (fs.existsSync(`${mainActivity}.java`)) {
  fs.writeFileSync(`${mainActivity}.java`, `package ${capacitor.appId};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        registerPlugin(RafiqPrintPlugin.class);
    }
}
`);
} else {
  throw new Error('Capacitor MainActivity.java or MainActivity.kt was not found.');
}
