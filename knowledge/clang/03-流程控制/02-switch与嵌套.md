---
order: 2
---

# 流程控制 · switch与嵌套

> **这节学什么**：`switch` 的等值判断、穿透规则、`break` 这道闸，以及和 `if` 怎么选。
> **前置**：`01-if与关系逻辑`。
> **学完你能**：用 `switch` 写菜单和状态码，知道漏 `break` 会发生什么。

---

<details class="t-more">
<summary>一、知识地图</summary>


| 知识点 | 关键结论 |
|---|---|
| `switch` 语法 | `switch (整型/字符表达式)` + `case 常量:` |
| `case` 的本质 | 只是一个**跳转标签**，不是"如果" |
| `break` | 没有它就**穿透**到下一个 case |
| `default` | 兜底分支，位置随意 |
| 适用边界 | 只能等值，不能写范围 |
| 嵌套 | `if` 里套 `switch`、`switch` 里套 `if` 都可以，但别超两层 |

---

</details>

## 二、`switch` 的四条规则

```c
switch (grade) {
case 'A':
    printf("优秀\n");
    break;              /* ⛔ 忘了它就会继续往下执行 */
case 'B':
case 'C':               /* 多个 case 共用一段代码：故意不写 break */
    printf("合格\n");
    break;
default:
    printf("不合格\n");
}
```

| # | 规则 | 违反的后果 |
|---|---|---|
| 1 | 表达式必须是**整型或字符型** | `switch(1.5)` 编译错误 |
| 2 | `case` 后必须是**常量** | 写变量、写范围都编译错误 |
| 3 | 一般每个 `case` 末尾要 `break` | 不加会"穿透" |
| 4 | `default` 可放任意位置 | 放前面也能跑，只是容易看错 |

**试卷里最容易错的几条**：

| 你可能这样想 | 实际 |
|---|---|
| `switch` 里能放浮点或字符串 | **只接受整型**（含 char、枚举）；`switch(1.5)`、字符串都编译不过 |
| `case 1;` 这样写没问题 | 跟的是**冒号**不是分号，而且必须是**整型常量表达式**，变量和范围都不行 |
| `default` 放最后就不参与穿透 | 位置任意，**同样会穿透**：后面没有 `break` 会接着往下执行 |

---

## 三、"穿透"是特性还是 bug？

```c
switch (n) {
case 1: printf("1");
case 2: printf("2"); break;
default: printf("d");
}
/* 输入 1 → 输出 "12" */
```

:::steps 命中 case 1，为什么输出了 12
switch (n) {           :: n = 1
case 1: printf("1");   :: 命中这里，打印 1
case 2: printf("2");   :: 没有 break → 继续往下执行，打印 2
        break;         :: 遇到 break，才真正跳出去
}                      :: 所以屏幕上出现的是 12
:::

`case` 在机器层面只是一个**跳转标签**：程序跳到 `case 1` 的位置，然后就像普通语句一样一条条往下走，直到遇到 `break`（或 switch 结束）。

**默认行为是"往下流"**。这有两种用法：

- **故意不写**：多个 `case` 共用同一段代码（上面 `case 'B': case 'C':`）。
- **忘了写**：本该只执行一段，结果多执行了几段 —— 这是 bug。

**判据**：不写 `break` 的地方，必须有注释说明"故意穿透"，否则一律补上。

---

## 四、`switch` 和 `if` 怎么选

| 场景 | 用哪个 | 原因 |
|---|---|---|
| 判断**某个变量等于几个固定值之一** | `switch` | 结构清晰，编译器可优化成跳转表 |
| 判断**范围**（`x > 60`） | `if` | `case` 不能写范围 |
| 判断**多个变量的组合条件** | `if` | `switch` 只有一个表达式 |
| 判断**字符串** | `if` + `strcmp` | `switch` 不支持字符串 |

```c
switch (score / 10) {        /* 小技巧：先做整除，把范围变成等值 */
case 10: case 9: printf("A"); break;
case 8:          printf("B"); break;
case 7:          printf("C"); break;
case 6:          printf("D"); break;
default:         printf("F");
}
```

> 这个"除以 10 再 switch"是常见的档次划分写法，但要注意 `case 10`（100 分）必须单独列，否则 100/10 = 10 落不到 9 那一档。

---

## 五、嵌套：能少用就少用

```c
if (a > 0) {
    switch (b) {
    case 1: printf("a>0 且 b=1\n"); break;
    case 2: printf("a>0 且 b=2\n"); break;
    default: printf("a>0 且 b 是其他值\n");
    }
} else {
    printf("a<=0\n");
}
```

**超过两层的嵌套就该抽函数或提前 return**：

```c
if (a <= 0) { printf("a<=0\n"); return; }   /* 提前返回，减少一层 */
switch (b) { … }
```

---

<details class="t-more">
<summary>六、完整例子：分段函数（用 `if`）</summary>


$$y = \begin{cases} x & x < 1 \\ 2x - 1 & 1 \le x < 10 \\ 3x - 11 & x \ge 10 \end{cases}$$

```c
#include <stdio.h>
int main()
{
    double x, y;
    printf("输入 x: ");
    if (scanf("%lf", &x) != 1) {
        printf("输入无效\n");
        return 1;
    }
    if (x < 1)
        y = x;
    else if (x < 10)          /* 隐含 x >= 1，不用再写一遍 */
        y = 2 * x - 1;
    else
        y = 3 * x - 11;
    printf("y = %.2f\n", y);
    return 0;
}
```

> 多分支里**没写的前置条件就是隐含条件**。写反了会重复判断或漏判。

---

</details>

<details class="t-more">
<summary>七、易错点速查</summary>


| 症状 | 原因 | 正确做法 |
|---|---|---|
| 输入 1 却输出 "12" | 漏 `break` | 补 `break` |
| `switch` 报错 `case label does not reduce to an integer constant` | `case` 后写了变量 | 只能写常量 |
| `switch` 判断范围失效 | 用了 `case x > 60` | 改 `if`，或先 `x / 10` |
| 所有情况都不进 | 表达式类型与 `case` 不匹配（如 `char` vs 多字符常量） | 类型对齐 |
| `default` 放最后却没生效 | 前面某 `case` 漏 `break` 提前流走了 | 检查 `break` |
| `switch` 里定义变量报错 | 在 `case` 后直接定义并初始化 | 加花括号 `case 1: { int t = 1; … }` |

---

</details>

<details class="t-more">
<summary>八、拓展：`switch` 和枚举是一对</summary>


```c
enum Color { RED, GREEN, BLUE };

const char *name(enum Color c)
{
    switch (c) {
    case RED:   return "红";
    case GREEN: return "绿";
    case BLUE:  return "蓝";
    }
    return "未知";
}
```

好处：枚举值有限，`switch` 能一眼看全所有分支。**加了新枚举值忘了处理**，有些编译器（`-Wswitch`）会警告——这是把"漏分支"交给编译器检查的实用技巧。

---

</details>

<details class="t-more">
<summary>你可能这样想</summary>


这一节有三处「读起来顺、实际会错」的地方，先过一遍再看自测：

| 你可能这样想 | 其实 |
|---|---|
| ① `switch` 可以判字符串或浮点 | 只能判**整数、字符、枚举**。字符串要用 `strcmp` + `if`，浮点因为精度问题也不能直接 switch。 |
| ② 每个 `case` 结束会自动跳出 | **不会**。不写 `break` 就继续往下穿透，把后面所有 case 的语句都执行一遍——这是 switch 最经典的错误。 |
| ③ `default` 必须放在最后 | 可以放任何位置。放在中间时，前面 case 都不匹配会跳到 default，然后**继续往下**执行后面的 case。 |

---

</details>

## 九、自测

:::quiz
Q: `switch(n){case 1: printf("1"); case 2: printf("2"); break; default: printf("d");}`，n=1 时输出：
A: 1
B: 12
C: 2
D: 1d
ANS: B
WHY: `case 1` 执行完 `printf("1")` 后没有 `break`，会继续执行 `case 2` 的语句，遇到 `break` 才停，所以是 `12`。
- 选 A：漏看 case 1 没有 break
- 选 C：n=1 是从 case 1 开始
- 选 D：default 在 break 之后，不会执行
:::

:::quiz
Q: 关于 `switch`，下面说法正确的是：
A: `case` 后面可以写范围，如 `case 60...100:`
B: `switch` 的表达式可以是 `double`
C: `case` 后面必须是编译期常量
D: `default` 必须放在最后
ANS: C
WHY: `case` 的值在编译时就要确定，所以只能是常量（字面量、枚举、`const` 常量表达式），不能是变量。
- 选 A：`case` 不支持范围（GCC 有扩展语法，但不可移植）
- 选 B：`switch` 只接受整型/字符型，`double` 不行
- 选 D：`default` 位置随意，放中间也能编译
:::

:::quiz
Q: `int x = 3; switch (x) { default: printf("D"); case 1: printf("1"); break; case 2: printf("2"); break; }` 输出什么？
A: D
B: D1
C: 1
D: 编译错误
ANS: B
WHY: `default` 位置任意，而且**同样会穿透**。x=3 不匹配任何 case，从 default 开始打印 D；后面 `case 1` 紧跟着继续打印 1，遇到 break 才停。结果是 `D1`。
- 选 A：漏看了 default 后面的穿透
- 选 C：x 不是 1，不会从 case 1 开始
- 选 D：default 放最前面完全合法
:::

---

## 下一节

**流程控制 · 三种循环**
