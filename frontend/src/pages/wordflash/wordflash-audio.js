/**
 * 一分钟单词 · 配音时长表（生成物，别手改）
 *
 * 由 .workbuddy/gen-wf-audio.py 出音频后，.workbuddy/mk-wf-audio-module.mjs 写入本文件。
 * 单位秒，取自 mp3 实际长度。前端用它把「每段演多久」和旁白对齐，
 * 而不是写死 6 秒 —— 有的词念 4.9 秒、有的念 7.2 秒，写死就会把话切断。
 *
 * ⛔ 重新生成音频后必须重跑本脚本，否则画面与旁白错位。
 */
export const DUR = {
  like: { intro: 5.95, words: [7.34, 7.08, 7.8, 6.62, 7.3, 8.11, 7.44, 7.13], outro: 8.28 },
  proof: { intro: 6.53, words: [7.15, 7.3, 6.91, 6.91, 7.13, 7.08], outro: 4.61 },
  free: { intro: 6.38, words: [7.1, 6.89, 6.14, 6.7, 5.64, 6.46], outro: 6.26 },
  out: { intro: 7.75, words: [6.96, 7.01, 6.7, 7.08, 6.6, 6.58], outro: 5.04 },
  over: { intro: 6.77, words: [6.22, 6.72, 5.88, 7.06, 7.15, 6.84], outro: 5.64 },
  under: { intro: 6.36, words: [7.08, 5.66, 5.88, 6.84, 6.46, 6.19], outro: 5.74 },
  less: { intro: 6.96, words: [6.82, 6.38, 5.93, 6.24, 6.5, 7.03], outro: 5.54 },
  ful: { intro: 5.93, words: [6.74, 6.24, 5.23, 5.26, 6.5, 6.46], outro: 6.38 },
  tele: { intro: 5.21, words: [6.6, 6.34, 5.83, 6.82, 6.12, 6.89], outro: 4.7 },
  phobia: { intro: 5.95, words: [6.94, 7.54, 6.67, 6.74, 7.01], outro: 6.1 },
};

/** 词与词之间的呼吸（秒），让画面切换有个落点 */
export const GAP = 0.3;
/** 片头念完再停一会儿，别一读完就跳词 */
export const INTRO_TAIL = 0.5;
/** 片尾留白，给「回想一遍」留时间 */
export const TAIL = 1.2;
