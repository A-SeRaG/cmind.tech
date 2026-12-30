/**
 * CMind lesson format. A lesson is a list of slides; a slide is a list of blocks the platform draws
 * itself (text, pictures, code, video, questions, games), each with an optional entrance animation.
 * Stored as JSON in lesson_content; pictures live in the private lesson-media bucket.
 */

export type Effect = 'none' | 'fade' | 'up' | 'down' | 'left' | 'right' | 'zoom' | 'pop';
/** step 0 = appears with the slide; 1, 2, 3… = appears on the 1st, 2nd, 3rd click. */
export interface Anim { effect: Effect; step: number; delay?: number }
/** Position in % of the slide (from PowerPoint, or set in the editor). Without it, blocks stack. */
export interface Box { x: number; y: number; w: number; h: number }
type Align = 'start' | 'center' | 'end';

interface Base { id: string; anim?: Anim; box?: Box }
export interface HeadingBlock extends Base { type: 'heading'; text: string; level: 1 | 2; align?: Align; size?: number }
export interface TextBlock extends Base { type: 'text'; text: string; size?: number; bold?: boolean; align?: Align; color?: string }
export interface ImageBlock extends Base { type: 'image'; path: string; alt: string; fit?: 'contain' | 'cover' }
export interface CodeBlock extends Base { type: 'code'; code: string; lang?: string }
export interface VideoBlock extends Base { type: 'video'; url: string }
export interface CalloutBlock extends Base { type: 'callout'; tone: 'info' | 'tip' | 'warn'; text: string }
export interface McqBlock extends Base { type: 'mcq'; question: string; options: { id: string; text: string }[]; correct: string[]; explain?: string }
export interface TrueFalseBlock extends Base { type: 'truefalse'; statement: string; answer: boolean; explain?: string }
/** text with blanks: "Egypt's capital is [[Cairo|القاهرة]]." (| separates accepted answers) */
export interface FillBlock extends Base { type: 'fill'; text: string; explain?: string }
export interface OrderBlock extends Base { type: 'order'; prompt: string; items: string[]; explain?: string }
export interface MatchBlock extends Base { type: 'match'; prompt: string; pairs: { left: string; right: string }[]; explain?: string }

export type Block = HeadingBlock | TextBlock | ImageBlock | CodeBlock | VideoBlock | CalloutBlock
  | McqBlock | TrueFalseBlock | FillBlock | OrderBlock | MatchBlock;
export type BlockType = Block['type'];
export type QuestionBlock = McqBlock | TrueFalseBlock | FillBlock | OrderBlock | MatchBlock;

export interface Slide { id: string; blocks: Block[]; bg?: string; notes?: string }
export interface LessonDoc { version: 1; title: string; ratio?: number; slides: Slide[] }

export const QUESTION_TYPES: BlockType[] = ['mcq', 'truefalse', 'fill', 'order', 'match'];
export const isQuestion = (b: Block): b is QuestionBlock => QUESTION_TYPES.includes(b.type);
