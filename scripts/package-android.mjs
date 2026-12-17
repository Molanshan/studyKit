import { execSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const androidDir = path.join(root, 'android')

if (!fs.existsSync(androidDir)) {
  throw new Error('android 目录不存在，请先执行 npx cap add android')
}

function javaMajor(javaHome) {
  const exe = path.join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
  if (!fs.existsSync(exe)) return 0
  try {
    const out = execSync(`"${exe}" -version 2>&1`, { encoding: 'utf8' })
    const match = out.match(/version "(\d+)/)
    return match ? Number(match[1]) : 0
  } catch {
    return 0
  }
}

function findJava() {
  const candidates = [
    process.env.JAVA_HOME,
    'E:/AndroidStudio/androiddata/jbr',
    'E:/IDEA/IntelliJ IDEA 2025.3/jbr',
    'C:/Program Files/Android/Android Studio/jbr',
    'C:/Program Files/JetBrains/IntelliJ IDEA 2025.3/jbr',
    'C:/Program Files/Java',
  ].filter(Boolean)
  // 扫描常见 JetBrains / Android Studio 安装目录
  const scanRoots = ['E:/', 'C:/Program Files/JetBrains', 'C:/Program Files']
  for (const base of scanRoots) {
    if (!fs.existsSync(base)) continue
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      if (!/IDEA|IntelliJ|Android|PyCharm|jdk|jbr/i.test(entry.name)) continue
      const dir = path.join(base, entry.name)
      candidates.push(dir)
      candidates.push(path.join(dir, 'jbr'))
      candidates.push(path.join(dir, 'jre'))
    }
  }
  for (const home of candidates) {
    if (javaMajor(home) >= 21) return { home, major: javaMajor(home) }
  }
  return null
}

function findAndroidSdk() {
  const localProps = path.join(androidDir, 'local.properties')
  if (fs.existsSync(localProps)) {
    const match = fs.readFileSync(localProps, 'utf8').match(/sdk\.dir=(.+)/)
    if (match) {
      const dir = match[1].trim().replace(/\\:/g, ':').replace(/\\\\/g, '/').replace(/\\/g, '/')
      if (fs.existsSync(path.join(dir, 'platforms'))) return dir
    }
  }
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    'E:/AndroidStudio/androidsdk',
    'E:/Android-Studio/androidsdk',
    path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk'),
  ].filter(Boolean)
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'platforms'))) return dir
  }
  return null
}

const java = findJava()
if (!java) throw new Error('未找到 JDK 21+，请设置 JAVA_HOME 后重试')
const sdk = findAndroidSdk()
if (!sdk) throw new Error('未找到 Android SDK，请设置 ANDROID_HOME 后重试')
console.log(`Java: ${java.home} (${java.major})`)
console.log(`Android SDK: ${sdk}`)

console.log('> npx cap sync android')
execSync('npx cap sync android', { cwd: root, stdio: 'inherit' })

const env = {
  ...process.env,
  JAVA_HOME: java.home,
  ANDROID_HOME: sdk,
  ANDROID_SDK_ROOT: sdk,
  Path: `${path.join(java.home, 'bin')};${process.env.Path || process.env.PATH || ''}`,
}

console.log('> gradlew assembleDebug')
const result = spawnSync(
  process.platform === 'win32' ? 'gradlew.bat' : './gradlew',
  ['assembleDebug', '--no-daemon', '--console=plain'],
  { cwd: androidDir, stdio: 'inherit', env, shell: process.platform === 'win32' },
)
if (result.status !== 0) {
  throw new Error(`Gradle 构建失败（exit ${result.status}）`)
}

const apk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
if (!fs.existsSync(apk)) throw new Error('未找到 APK 输出')
fs.mkdirSync(path.join(root, 'release'), { recursive: true })
const target = path.join(root, 'release', '题Kit-android.apk')
fs.copyFileSync(apk, target)
console.log(`Android APK 已生成：\n${target}`)
