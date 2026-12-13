/**
 * "Culori și forme" ('colors-shapes'): the game module (docs/LITTLE.md). The round generator is pure (generator.ts);
 * this file only draws one task.
 */
import { capitalize, colorWord, nounForm, withColor } from '../../agreement'
import { BasketSvg, PaintBlob, ShapeSvg, ToySvg } from '../../art'
import { SHAPES, TOYS } from '../../lexicon'
import BigChoice from '../../ui/BigChoice'
import SortBoard from '../../ui/SortBoard'
import { useTaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleTaskProps } from '../../types'
import { makeRound, say, type ColorsShapesTask } from './generator'

function TaskView({ task, kit, onDone }: LittleTaskProps<ColorsShapesTask>) {
  const fb = useTaskFeedback(kit, onDone)
  const { lang } = kit

  switch (task.kind) {
    case 'tap-color':
      return (
        <div className="flex w-full flex-1 flex-wrap content-center items-center justify-center gap-4" data-testid="cs-tap-color">
          {task.options.map((o) => {
            const right = o.id === task.answer
            return (
              <BigChoice
                key={o.id}
                id={o.id}
                label={withColor(TOYS[o.toy], o.color, lang)}
                isRight={right}
                fb={fb}
                onTap={() => (right ? fb.right(say.isColor(o.toy, o.color, lang)) : fb.wrong(o.id, say.isColor(o.toy, o.color, lang)))}
              >
                <ToySvg toy={o.toy} color={o.color} size={task.options.length > 2 ? 96 : 120} />
              </BigChoice>
            )
          })}
        </div>
      )

    case 'what-color':
      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-6" data-testid="cs-what-color">
          <button
            type="button"
            aria-label={capitalize(nounForm(TOYS[task.thing.toy], lang))}
            onClick={() => kit.say(task.instruction.say)}
            className="rounded-3xl bg-white p-3 shadow-md active:scale-95"
          >
            <ToySvg toy={task.thing.toy} color={task.thing.color} size={150} />
          </button>
          <div className="flex flex-wrap justify-center gap-4">
            {task.options.map((c) => {
              const right = c === task.thing.color
              return (
                <BigChoice
                  key={c}
                  id={c}
                  label={colorWord(c, null, lang)}
                  isRight={right}
                  fb={fb}
                  size="md"
                  onTap={() => (right ? fb.right(say.isColor(task.thing.toy, c, lang)) : fb.wrong(c, say.thisColor(c, lang)))}
                >
                  <PaintBlob color={c} size={76} />
                </BigChoice>
              )
            })}
          </div>
        </div>
      )

    case 'sort-color':
      return (
        <SortBoard
          kit={kit}
          fb={fb}
          items={task.items.map((i) => ({
            id: i.id,
            target: i.color,
            name: withColor(TOYS[i.toy], i.color, lang),
            wrongSay: say.isColor(i.toy, i.color, lang),
            draw: (s) => <ToySvg toy={i.toy} color={i.color} size={s} />,
          }))}
          baskets={task.baskets.map((c) => ({ id: c, label: colorWord(c, null, lang), draw: (s) => <BasketSvg color={c} size={s} /> }))}
        />
      )

    case 'tap-shape':
      return (
        <div className="flex w-full flex-1 flex-wrap content-center items-center justify-center gap-4" data-testid="cs-tap-shape">
          {task.options.map((o) => {
            const right = o.id === task.answer
            return (
              <BigChoice
                key={o.id}
                id={o.id}
                label={nounForm(SHAPES[o.shape], lang, { definite: false })}
                isRight={right}
                fb={fb}
                onTap={() => (right ? fb.right() : fb.wrong(o.id, say.thisShape(o.shape, lang)))}
              >
                <ShapeSvg shape={o.shape} color={o.color} size={task.options.length > 2 ? 96 : 120} />
              </BigChoice>
            )
          })}
        </div>
      )

    case 'sort-shape':
      return (
        <SortBoard
          kit={kit}
          fb={fb}
          items={task.items.map((i) => ({
            id: i.id,
            target: i.shape,
            name: nounForm(SHAPES[i.shape], lang, { definite: false }),
            wrongSay: say.thisShape(i.shape, lang),
            draw: (s) => <ShapeSvg shape={i.shape} color={i.color} size={s} />,
          }))}
          baskets={task.baskets.map((sh) => ({
            id: sh,
            label: nounForm(SHAPES[sh], lang, { plural: true, definite: false }),
            draw: (s) => <BasketSvg shape={sh} size={s} />,
          }))}
        />
      )

    case 'color-shape':
      return (
        <SortBoard
          kit={kit}
          fb={fb}
          items={task.items.map((i) => ({
            id: i.id,
            target: i.shape === task.target.shape && i.color === task.target.color ? 'basket' : null,
            name: withColor(SHAPES[i.shape], i.color, lang, { definite: false }),
            wrongSay: say.shapeWithColor(i.shape, i.color, lang),
            draw: (s) => <ShapeSvg shape={i.shape} color={i.color} size={s} />,
          }))}
          baskets={[{ id: 'basket', label: task.instruction.say, draw: (s) => <BasketSvg size={s} /> }]}
          itemSize={60}
        />
      )
  }
}

const game: LittleGameModule<ColorsShapesTask> = { makeRound, TaskView }
export default game
