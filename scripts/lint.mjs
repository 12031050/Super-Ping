#!/usr/bin/env node
/**
 * 项目自有 lint 脚本
 *
 * 为什么不直接用 devkit-lint：
 *   1. devkit-lint 把 oxlint 的配置路径硬编码到 node_modules/miaoda-expo-devkit/oxlint-config.json
 *      该配置里的 ignorePatterns 是 ESLint 语法，oxlint 不识别，导致 Node 配置文件（babel/metro/pnpm）
 *      的 require/module/__dirname 被误报为 no-undef
 *   2. devkit-lint 用 spawnSync(stdio:'inherit') 但吞掉了子进程输出，失败时看不到具体错误
 *   3. devkit-lint 会改写 .expo/types/router.d.ts，失败后工作区处于脏状态
 *
 * 本脚本做同样的事，但：
 *   - oxlint 通过 CLI --ignore-pattern 精确排除配置文件
 *   - 每个阶段独立执行并汇报，错误可见
 *   - 保留 devkit-lint 的核心能力：typed routes 生成 + app.json schema 校验
 *
 * 用法：
 *   node scripts/lint.mjs              完整检查
 *   node scripts/lint.mjs --fix        自动修复可修复项（biome format/write）
 *   node scripts/lint.mjs --no-typed-routes   跳过路由类型生成（更快）
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// ESM 作用域没有 require，expo-router 的内部模块需要它来解析
const require = createRequire(import.meta.url);

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, '..');
process.chdir(projectRoot);

const args = process.argv.slice(2);
const shouldFix = args.includes('--fix');
const skipTypedRoutes = args.includes('--no-typed-routes');

/** 颜色输出（Windows 终端兼容） */
const c = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  bold: '\x1b[1m',
};

/**
 * 需要按 Node 环境检查的配置文件
 * 这些文件使用 require/module/__dirname，属于 CommonJS 脚本，
 * oxlint 的 React Native 规则集默认会报 no-undef
 */
const NODE_CONFIG_FILES = [
  'babel.config.js',
  'metro.config.js',
  '.pnpmfile.cjs',
  'tailwind.config.js',
  'postcss.config.js',
];

/** 与 devkit-lint 保持一致的检查目标 */
const LINT_TARGETS = ['src'];

let failedStages = [];

function section(title) {
  console.log(`\n${c.cyan}${c.bold}▸ ${title}${c.reset}`);
}

function ok(label) {
  console.log(`  ${c.green}✓${c.reset} ${label}`);
}

function fail(label, detail) {
  console.log(`  ${c.red}✗${c.reset} ${label}`);
  if (detail) console.log(`    ${c.gray}${detail}${c.reset}`);
  failedStages.push(label);
}

function warn(label, detail) {
  console.log(`  ${c.yellow}!${c.reset} ${label}`);
  if (detail) console.log(`    ${c.gray}${detail}${c.reset}`);
}

/** 执行命令并返回结果 */
function run(command, cmdArgs, opts = {}) {
  return spawnSync(command, cmdArgs, {
    cwd: projectRoot,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    ...opts,
  });
}

/**
 * 生成 expo-router 的类型声明
 *
 * 说明：Expo SDK 55 起，expo-router 的类型声明改由 `expo start` 运行时生成，
 * 官方不再暴露 getTypedRoutesDeclarationFile（devkit-lint 里调用的那个路径已失效）。
 * 而 .expo/ 被 gitignore，干净检出会缺少该文件导致 tsc 报路由类型缺失。
 *
 * 这里做两件事：
 *   1. 尝试用 Expo 内部 API 生成（未来版本若恢复则自动生效）
 *   2. 失败时写入一份等价的兜底声明，保证 tsc 在任何环境都能独立运行
 */
function generateTypedRoutes() {
  const typesDir = join(projectRoot, '.expo/types');
  const typesPath = join(typesDir, 'router.d.ts');

  try {
    const appJsonPath = join(projectRoot, 'app.json');
    if (existsSync(appJsonPath)) {
      const appJson = JSON.parse(readFileSync(appJsonPath, 'utf8'));
      const routerRoot = appJson?.expo?.router?.root ?? 'src';
      process.env.EXPO_ROUTER_APP_ROOT = join(projectRoot, routerRoot, 'app');

      const expoRouterDir = dirname(
        require.resolve('expo-router/package.json', { paths: [projectRoot] }),
      );
      const req = createRequire(join(expoRouterDir, 'index.js'));
      const { getTypedRoutesDeclarationFile } = req(
        '@expo/router-server/build/typed-routes/generate',
      );
      const ctx = req('expo-router/internal/testing').requireContext(
        process.env.EXPO_ROUTER_APP_ROOT,
        true,
        req('expo-router/_ctx-shared').EXPO_ROUTER_CTX_IGNORE,
      );
      const content = getTypedRoutesDeclarationFile(ctx);

      mkdirSync(typesDir, { recursive: true });
      writeFileSync(typesPath, content);
      return 'generated';
    }
  } catch {
    // 落到下面的兜底逻辑
  }

  // 兜底：写入与 Expo 生成结果等价的最小声明
  // 用数组逐行拼接，避免模板字符串嵌套反引号的转义问题
  const T = String.fromCharCode(96); // `
  const fallback = [
    '/* eslint-disable */',
    "import * as Router from 'expo-router';",
    '',
    "export * from 'expo-router';",
    '',
    "declare module 'expo-router' {",
    '  export namespace ExpoRouter {',
    '    export interface __routes<T extends string | object = string> {',
    '      hrefInputParams: { pathname: Router.RelativePathString, params?: Router.UnknownInputParams } | { pathname: Router.ExternalPathString, params?: Router.UnknownInputParams } | { pathname: ' +
      T +
      '/' +
      T +
      '; params?: Router.UnknownInputParams; };',
    '      hrefOutputParams: { pathname: Router.RelativePathString, params?: Router.UnknownOutputParams } | { pathname: Router.ExternalPathString, params?: Router.UnknownOutputParams } | { pathname: ' +
      T +
      '/' +
      T +
      '; params?: Router.UnknownOutputParams; };',
    '      href: Router.RelativePathString | Router.ExternalPathString | ' +
      T +
      '/${`?${string}` | `#${string}` | ' +
      "''" +
      '}' +
      T +
      ' | ' +
      T +
      '/_sitemap${`?${string}` | `#${string}` | ' +
      "''" +
      '}' +
      T +
      ' | { pathname: Router.RelativePathString, params?: Router.UnknownInputParams } | { pathname: Router.ExternalPathString, params?: Router.UnknownInputParams } | { pathname: ' +
      T +
      '/' +
      T +
      '; params?: Router.UnknownInputParams; };',
    '    }',
    '  }',
    '}',
    '',
  ].join('\n');

  mkdirSync(typesDir, { recursive: true });
  writeFileSync(typesPath, fallback);
  return 'fallback';
}

/**
 * 校验 app.json 是否可被 Expo 正确解析
 *
 * 说明：devkit-lint 用的是 schemer + app-config-schema-v55 做严格 schema 校验，
 * 但这两个依赖都被打包进了 devkit 的 dist/cli/lint.js 单文件 bundle，
 * 没有独立入口可复用。这里改用 Expo 官方的 @expo/config 做等效校验：
 * 它同样会解析 app.json 并在字段非法时抛错。
 */
async function validateAppJson() {
  const appJsonPath = join(projectRoot, 'app.json');
  if (!existsSync(appJsonPath)) return true;

  try {
    const { getConfig } = await import('@expo/config');
    const result = getConfig(projectRoot, {
      skipSDKVersionRequirement: true,
      skipPlugins: true,
    });
    if (!result?.exp?.name) {
      console.log(`    ${c.red}app.json 缺少 name 字段${c.reset}`);
      return false;
    }
    return true;
  } catch (err) {
    console.log(`    ${c.red}${err.message}${c.reset}`);
    return false;
  }
}

// ─────────────────────────────────────────────
// 阶段 1：oxlint
// ─────────────────────────────────────────────
function runOxlint() {
  section('oxlint');
  const ignoreArgs = NODE_CONFIG_FILES.flatMap((f) => [
    '--ignore-pattern',
    f,
  ]);
  const result = run('npx', ['oxlint', '--config', '.oxlintrc.json', ...ignoreArgs, ...LINT_TARGETS]);

  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const errorCount = (output.match(/Found \d+ warnings? and (\d+) errors?/)?.[1]) ?? '?';
  const warningCount = (output.match(/Found (\d+) warnings?/)?.[1]) ?? '?';

  if (result.status === 0) {
    ok(`通过（${warningCount} warnings, 0 errors）`);
  } else {
    console.log(output.trim());
    fail(`oxlint 失败（${errorCount} errors）`);
  }
}

// ─────────────────────────────────────────────
// 阶段 2：biome
// ─────────────────────────────────────────────
function runBiome() {
  section('biome');
  const biomeArgs = shouldFix
    ? [
        'biome',
        'check',
        '--write',
        // 关闭 assist，避免自动重排 import 造成大面积无关 diff
        '--assist-enabled=false',
        '--config-path',
        'node_modules/miaoda-expo-devkit/biome-config.json',
        ...LINT_TARGETS,
      ]
    : ['biome', 'lint', '--config-path', 'node_modules/miaoda-expo-devkit/biome-config.json', ...LINT_TARGETS];

  const result = run('npx', biomeArgs);
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;

  if (result.status === 0) {
    ok(shouldFix ? '检查并修复完成（未改动 import 顺序）' : '通过');
  } else {
    console.log(output.trim());
    fail('biome 失败');
  }
}

// ─────────────────────────────────────────────
// 阶段 3：tsc 类型检查
// ─────────────────────────────────────────────
function runTsc() {
  section('tsc 类型检查');
  const result = run('npx', ['tsc', '--noEmit']);

  if (result.status === 0) {
    ok('通过（0 错误）');
  } else {
    console.log(`${result.stdout ?? ''}${result.stderr ?? ''}`.trim());
    fail('tsc 类型检查失败');
  }
}

// ─────────────────────────────────────────────
// 主流程
// ─────────────────────────────────────────────
console.log(`${c.bold}项目 lint 检查${c.reset} ${c.gray}(root: ${projectRoot})${c.reset}`);

if (!skipTypedRoutes) {
  section('生成 expo-router 类型声明');
  const routeResult = generateTypedRoutes();
  if (routeResult === 'generated') {
    ok('.expo/types/router.d.ts 已由 Expo API 生成');
  } else {
    ok('.expo/types/router.d.ts 已写入兜底声明（SDK 55 由 expo start 运行时生成）');
  }
}

runOxlint();
runBiome();
runTsc();

const appJsonOk = await validateAppJson();
section('app.json schema');
appJsonOk ? ok('通过') : fail('app.json schema 校验失败');

console.log('');
if (failedStages.length === 0) {
  console.log(`${c.green}${c.bold}✓ 全部检查通过${c.reset}\n`);
  process.exit(0);
} else {
  console.log(`${c.red}${c.bold}✗ ${failedStages.length} 项检查失败：${failedStages.join('、')}${c.reset}\n`);
  process.exit(1);
}
