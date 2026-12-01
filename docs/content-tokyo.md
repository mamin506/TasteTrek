# 东京 content

The first city's two generators and their chains. `src/game/content.ts` and the art in `public/art/` both follow this list. Change it here first.

Ids are stable: saves store them, and art files are named after them (`<chain>-<level>.svg`, `<generator>-<level>.svg`).

## 米篮 generator (`riceBasket`) makes the `rice` chain

| Gen Lv | Name | What it looks like |
|---|---|---|
| 1 | 草编小篮 | a small woven straw basket |
| 2 | 竹篮 | a neat bamboo basket |
| 3 | 木米桶 | a wooden rice tub with metal bands |
| 4 | 陶瓷米缸 | a glazed ceramic rice jar with a pattern |
| 5 | 铜釜 | a shiny copper rice cauldron |
| 6 | 电饭煲 | a cute electric rice cooker with a display |
| 7 | 智能料理机 | a glowing hi-tech smart cooker with lights and a screen |

| Item | Name |
|---|---|
| 1 | 稻穗 |
| 2 | 米粒 |
| 3 | 米饭 |
| 4 | 饭团 |
| 5 | 细卷 |
| 6 | 手卷 |
| 7 | 寿司 |
| 8 | 军舰寿司 |
| 9 | 寿司拼盘 |
| 10 | 便当 |
| 11 | 鳗鱼饭 |
| 12 | 亲子丼 |
| 13 | 樱花便当 |
| 14 | 寿司船 |
| 15 | 怀石料理 |

## 鱼竿 generator (`fishingRod`) makes the `fish` chain

| Gen Lv | Name | What it looks like |
|---|---|---|
| 1 | 竹竿 | a simple bamboo pole with a string |
| 2 | 木钓竿 | a varnished wooden rod |
| 3 | 卷线钓竿 | a rod with a reel |
| 4 | 碳纤维竿 | a sleek carbon rod |
| 5 | 渔网 | a big fishing net |
| 6 | 小渔船 | a little fishing boat |
| 7 | 声呐渔船 | a hi-tech boat with a sonar dish and lights |

| Item | Name |
|---|---|
| 1 | 小鱼 |
| 2 | 鱼片 |
| 3 | 鱼板 |
| 4 | 鱼丸 |
| 5 | 天妇罗 |
| 6 | 烤秋刀鱼 |
| 7 | 味噌汤 |
| 8 | 乌冬面 |
| 9 | 拉面 |
| 10 | 豚骨拉面 |
| 11 | 海鲜丼 |
| 12 | 关东煮 |
| 13 | 寿喜烧 |
| 14 | 刺身拼盘 |
| 15 | 豪华刺身船 |

## Locks

A generator's level caps how far its chain merges:

| Gen Lv | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| Highest item | 5 | 7 | 9 | 11 | 13 | 14 | 15 |

A generator's next level unlocks as she progresses through the city. The unlock points are fractions of the city's length, so changing the length moves them with it.
