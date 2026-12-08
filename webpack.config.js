import CopyPlugin from 'copy-webpack-plugin';
import webpack from 'webpack';
import { TransformAsyncModulesPlugin } from 'transform-async-modules-webpack-plugin';
import pkgJson from './package.json' with { type: 'json' };
import TerserPlugin from 'terser-webpack-plugin';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const requireCjs = createRequire(import.meta.url);
const { AssertNoBareRequirePlugin } = requireCjs('./tools/assert-no-bare-require.cjs');

/** @type {(env: Record<string, string>) => (import('webpack').Configuration)[]} */
const makeConfig = (env) => {
  const isModern = env && env.modern;
  // Dev-only instrumentation; see src/perf_mon.js. Off unless `--env perf`.
  const withPerfMon = !!(env && env.perf);

  return [
    {
      target: isModern ? 'browserslist:chrome 87' : ['web', 'es5'],
      devtool: false,
      entry: {
        index: './src/index.js',
        userScript: {
          import: './src/userScript.js',
          filename: 'webOSUserScripts/[name].js'
        }
      },
      resolve: {
        extensions: ['.mjs', '.cjs', '.js', '.json', '.ts'],
        alias: {
          ...(withPerfMon
            ? {}
            : { [path.resolve(__dirname, 'src/perf_mon.js')]: false }),
          ...(isModern ? {
          // Strip global polyfills for modern build
          'core-js-pure': false,
          '@babel/runtime-corejs3': false,
          'regenerator-runtime': false,
          'regenerator-runtime/runtime': false,
          'whatwg-fetch': false,
          
          // Strip local polyfills
          // Chrome 87 has every built-in polyfills.js installs, so the whole
          // file is dead weight (and a pile of no-op feature checks) here.
          [path.resolve(__dirname, 'src/polyfills.js')]: false,
          [path.resolve(__dirname, 'src/domrect-polyfill.js')]: false,
          [path.resolve(__dirname, 'src/emoji-font.js')]: false,
		  [path.resolve(__dirname, 'src/hooks/buffer-limit.js')]: false,
          [path.resolve(__dirname, 'src/emoji-font.css')]: false
          } : {
          // DeArrow's title formatter: 48 KiB, and of the TVs the legacy build
          // runs on only webOS 5 and 6 could use it (upstream 0.8.5 b2).
          [path.resolve(__dirname, 'src/dearrow/formatter.js')]: path.resolve(__dirname, 'src/dearrow/formatter-absent.js'),
          // Black tile previews occur on webOS 22+ only (upstream 0.8.6 b2).
          [path.resolve(__dirname, 'src/preview-cover.js')]: path.resolve(__dirname, 'src/preview-cover-absent.js')
          })
        }
      },
      module: {
        rules: [
          {
            test: /\.[mc]?[jt]s$/i,
            loader: 'babel-loader',
            // Restore original exclude for legacy to maintain compatibility
            // Modern build excludes all node_modules for speed
            exclude: isModern 
              ? /node_modules/ 
              : [
                  /node_modules[\\/]core-js/,
                  /node_modules[\\/]webpack[\\/]buildin/
                ],
            options: isModern ? {
              // modern config
              cacheDirectory: true,
              babelrc: false,
              configFile: false,
              presets: [
                ['@babel/preset-env', {
                  targets: 'chrome 87', 
                  bugfixes: true,
                  modules: false,
                  useBuiltIns: false
                }]
                // REMOVED missing '@babel/preset-typescript'
              ],
              plugins: [
                 // Use the plugin you already have installed instead of the preset
                 ['@babel/plugin-transform-typescript', { strictMode: true }]
              ]
            } : {
              // LEGACY CONFIGURATION (Uses babel.config.js)
              cacheDirectory: true
            },
            resolve: {
              fullySpecified: false
            }
          },
          {
            test: /\.(png|svg)$/i,
            type: 'asset/inline'
          },
          {
            test: /\.css$/i,
            use: [
              // Every stylesheet handed to src/styles.js, which puts them in
              // the page as one <style>, written once (0.8.5 b2).
              path.resolve(__dirname, 'tools/css-collect-loader.cjs'),
              {
                loader: 'postcss-loader',
                options: {
                  postcssOptions: {
                    plugins: [
                      ['cssnano', {
                        preset: ['default', {
                          discardComments: { removeAll: true },
                          normalizeWhitespace: true,
                          colormin: true,
                          minifySelectors: true,
                          minifyFontValues: true,
                        }]
                      }]
                    ]
                  }
                }
              }
            ]
          }
        ]
      },
      optimization: {
        minimize: true,
        minimizer: [
          new TerserPlugin({
            terserOptions: {
              format: {
                comments: false,
                ascii_only: true,
              },
              compress: {
                drop_console: false,
                 drop_debugger: true,
                passes: 4,
                arrows: isModern,
                ecma: isModern ? 2020 : 5,
              },
              mangle: isModern ? true : { safari10: true },
            },
            extractComments: false,
          }),
        ],
      },
      performance: {
        hints: false,
      },
      plugins: [
        // Catches the "ReferenceError: require is not defined" failure mode at
        // build time instead of on the TV. See the plugin for the full story.
        new AssertNoBareRequirePlugin(),
        // Version shown in the settings panel heading: 1.0.0-pre-releaseNN -> "1.0.0 pre-releaseNN".
        new webpack.DefinePlugin({
          __YTNG_VERSION__: JSON.stringify(pkgJson.version.replace('-', ' '))
        }),
        new CopyPlugin({
          patterns: [
            { context: 'assets', from: '**/*' },
            { context: 'src', from: 'index.html' }
          ]
        }),
        // Only add Async Module support for Legacy builds
        ...(isModern ? [] : [
          new TransformAsyncModulesPlugin({
            // @ts-expect-error Bad types
            runtime: {
              version: pkgJson.devDependencies['@babel/plugin-transform-runtime']
            }
          })
        ])
      ]
    }
  ];
};

export default makeConfig;