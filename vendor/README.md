# Third-party libraries (self-hosted so the suite works offline)

| Folder | Library | Version | Licence |
|---|---|---|---|
| fontawesome/ | Font Awesome Free (CSS + woff2 fonts only) | 6.4.2 | Icons CC BY 4.0, fonts SIL OFL 1.1, code MIT |
| mp4-muxer/ | mp4-muxer (`mp4-muxer.min.js`) | 5.1.3 | MIT |
| three/ | three.js classic build (`three.min.js`), used by the Difficulty Trainer 3D view | 0.149.0 | MIT |
| mediapipe/pose/ | MediaPipe Pose, web runtime + heavy model (SIMD build only) | @mediapipe/pose 0.5.x | Apache-2.0 |

`three.min.js` has one change of ours, taken from later versions of three.js: a material's list of uniforms (`uniformsList`) is worked out
when it is first drawn, not when its program is made. That lets the graphics driver prepare all the programs side by side (`js/dd-viewer.js`,
`prepare`). Newer versions already do this.

To update one, replace the files in its folder and bump `VERSION` in `sw.js` so phones fetch the new copy.
