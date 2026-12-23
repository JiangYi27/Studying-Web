/**
 * 站点注册表
 */
module.exports = {
  sites: [
  {
    "key": "grammar",
    "name": "英语语法",
    "subtitle": "Grammar · 知识库",
    "contentRoot": "knowledge/grammar",
    "chaptersKey": "grammar",
    "theme": {
      "accent": "#4338ca"
    },
    "logoText": "lab研习室",
    "logo": "/image/logo/logo-english.png",
    "targetDate": "2027-04-16",
    "features": [
      "home",
      "course",
      "extension",
      "wordflash",
      "dashboard",
      "settings",
      "mindmap",
      "ranking",
      "badges",
      "tasks",
      "vocabulary",
      "collocations"
    ],
    "featureCustom": {
      "home": {
        "order": 10,
        "group": "学习知识"
      },
      "course": {
        "order": 20,
        "group": "学习知识"
      },
      "extension": {
        "order": 30,
        "group": "学习知识"
      },
      "wordflash": {
        "order": 35,
        "group": "学习知识"
      },
      "dashboard": {
        "order": 2,
        "group": "日常工具"
      },
      "settings": {
        "order": 3,
        "group": "成就与系统"
      },
      "mindmap": {
        "order": 50,
        "group": "学习知识"
      },
      "ranking": {
        "order": 1,
        "group": "成就与系统"
      },
      "badges": {
        "order": 2,
        "group": "成就与系统"
      },
      "tasks": {
        "order": 1,
        "group": "日常工具"
      },
      "vocabulary": {
        "order": 40,
        "group": "学习知识"
      },
      "collocations": {
        "order": 45,
        "group": "学习知识"
      }
    },
    "featureGroupOrder": [
      "学习知识",
      "日常工具",
      "成就与系统"
    ]
  },
  {
    "key": "clang",
    "name": "C语言",
    "subtitle": "C · 编程",
    "contentRoot": "knowledge/clang",
    "chaptersKey": "clang",
    "theme": {
      "accent": "#1d4ed8"
    },
    "logoText": "lab研习室",
    "logo": "/image/logo/logo-english.png",
    "targetDate": null,
    "features": [
      "home",
      "course",
      "clang-choice",
      "clang-fill",
      "ctrain",
      "settings"
    ],
    "featureCustom": {
      "home": {
        "order": 10,
        "group": "学习知识"
      },
      "course": {
        "order": 20,
        "group": "学习知识"
      },
      "clang-choice": {
        "order": 10,
        "group": "C 语言刷题"
      },
      "clang-fill": {
        "order": 20,
        "group": "C 语言刷题"
      },
      "ctrain": {
        "order": 30,
        "group": "C 语言刷题"
      },
      "settings": {
        "order": 1,
        "group": "成就与系统"
      }
    },
    "featureGroupOrder": [
      "学习知识",
      "C 语言刷题",
      "日常工具",
      "成就与系统"
    ]
  }
],
};