/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addCat, afterStep, catCount, catsChanged, catsFrom, catTag, deletedToast, deletionMessage, deletionPlan, editBody,
  editForm, EDIT_TEXT, formChanged, isRenamed, markDeleted, nameTaken, pendingTargetOf, renameCat, saveSteps,
  trackedOf, undoDeleted, unshareMessage, type EditCat, type EditView,
} from './projectEdit.ts';

const view: Pick<EditView, 'fields' | 'kind' | 'ownership'> = {
  kind: 'expense',
  fields: { icon: '✈️', name: 'חופשה ביוון', description: 'אוגוסט', budget: '12000', track_expense: true, track_income: false, track_savings: false },
  ownership: { personal: false, label: 'פרויקט משותף', hint: '', button: 'unshare', others_note: '' },
};

const was = trackedOf(view);

const cats = (): EditCat[] => catsFrom([
  { id: 'c1', type: 'expense', name: 'אוכל', icon: '🍽️' },
  { id: 'c2', type: 'expense', name: 'לינה', icon: null },
  { id: 'c3', type: 'income', name: 'החזרים', icon: '💰' },
]);

/** The categories of a change that went through. */
function ok(result: { cats: EditCat[] } | { error: string } | null): EditCat[] {
  assert.ok(result && 'cats' in result);
  return result.cats;
}

test('the form opens with the project as it is, the budget with its separators', () => {
  const form = editForm(view);
  assert.deepEqual(form, {
    kind: 'expense', icon: { value: '✈️', by: null }, name: 'חופשה ביוון', description: 'אוגוסט', budget: '12,000', personal: false,
  });
  assert.equal(editForm({ ...view, ownership: { ...view.ownership, personal: true } }).personal, true);
});

test('any field changed counts as a change, and only a change does', () => {
  const initial = editForm(view);
  assert.equal(formChanged({ ...initial }, initial), false);
  assert.equal(formChanged({ ...initial, kind: 'savings' }, initial), true);
  assert.equal(formChanged({ ...initial, icon: { value: '🏖', by: 'hand' } }, initial), true);
  assert.equal(formChanged({ ...initial, icon: { value: '✈️', by: 'hand' } }, initial), false);
  assert.equal(formChanged({ ...initial, name: 'x' }, initial), true);
  assert.equal(formChanged({ ...initial, description: 'x' }, initial), true);
  assert.equal(formChanged({ ...initial, budget: '1' }, initial), true);
});

test('the details are sent trimmed, and what it tracks stays as it was', () => {
  const form = { ...editForm(view), name: ' יוון ', icon: { value: ' 🏖 ', by: 'hand' as const }, description: ' ים ', budget: '1,250,000' };
  // An expense project tracking expenses only keeps it so (the site sends its boxes as they are)
  assert.deepEqual(editBody(form, was), {
    name: 'יוון', icon: '🏖', description: 'ים', budget_target: 1250000,
    track_expense: true, track_income: false, track_savings: false,
  });
  assert.equal(editBody(form, { ...was, track_income: true }).track_income, true);
  // An older project tracking an odd mix keeps it too
  const mixed = editBody(form, { kind: 'expense', track_expense: false, track_income: true, track_savings: true });
  assert.deepEqual([mixed.track_expense, mixed.track_income, mixed.track_savings], [false, true, true]);
  assert.equal(editBody({ ...form, budget: ' ' }, was).budget_target, null);
});

test('a kind changed here sets what it tracks anew', () => {
  const toSavings = editBody({ ...editForm(view), kind: 'savings' }, was);
  assert.deepEqual([toSavings.track_expense, toSavings.track_income, toSavings.track_savings], [false, false, true]);
  const toExpense = editBody({ ...editForm(view), kind: 'expense' }, { kind: 'savings', track_expense: false, track_income: false, track_savings: true });
  assert.deepEqual([toExpense.track_expense, toExpense.track_income, toExpense.track_savings], [true, true, false]);
  assert.deepEqual(trackedOf({ ...view, fields: { ...view.fields, track_savings: true } }),
    { kind: 'expense', track_expense: true, track_income: false, track_savings: true });
  assert.equal(trackedOf({ ...view, kind: 'savings' }).kind, 'savings');
});

test('unsharing says what the others recorded before, not after', () => {
  assert.equal(unshareMessage('2 עסקאות נרשמו כאן על ידי דניאל'),
    '2 עסקאות נרשמו כאן על ידי דניאל. אחרי ההחזרה הפרויקט יהיה גלוי רק למי שיצר אותו — גם את העסקאות האלה, והן יסומנו "הוזנה ע״י". השינוי ייכנס לתוקף בשמירה.');
  assert.equal(unshareMessage(''),
    'מעכשיו הפרויקט גלוי רק למי שיצר אותו. עסקאות שכבר נרשמו כמשותפות יישארו כך. השינוי ייכנס לתוקף בשמירה.');
});

test('categories arrive unchanged, a missing icon as 📦', () => {
  const list = cats();
  assert.equal(list[1]!.icon, '📦');
  assert.equal(list[1]!.origIcon, '📦');
  assert.equal(catsChanged(list), false);
  assert.equal(isRenamed(list[0]!), false);
});

test('a new category is checked, trimmed and marked new', () => {
  assert.deepEqual(addCat(cats(), 'expense', '🎫', '  ', 1), { error: EDIT_TEXT.noCatName });
  assert.deepEqual(addCat(cats(), 'expense', '🎫', ' אוכל ', 1), { error: EDIT_TEXT.catTaken });
  // The same name in another kind is fine
  assert.ok('cats' in addCat(cats(), 'income', '', 'אוכל', 1));
  const added = addCat(cats(), 'expense', ' ', ' כרטיסים ', 7);
  assert.ok('cats' in added);
  const c = added.cats.at(-1)!;
  assert.deepEqual(c, { id: 'new-7', type: 'expense', name: 'כרטיסים', icon: '🏷', origName: 'כרטיסים', origIcon: '🏷', isNew: true, deleted: null });
  assert.equal(catsChanged(added.cats), true);
  assert.equal(catTag(added.cats, c), EDIT_TEXT.tagNew);
});

test('a name taken counts only live categories of the same kind, and not the one renamed', () => {
  const list = markDeleted(cats(), 'c1', null);
  assert.equal(nameTaken(list, 'אוכל', 'expense'), false);
  assert.equal(nameTaken(cats(), 'אוכל', 'expense'), true);
  assert.equal(nameTaken(cats(), 'אוכל', 'expense', 'c1'), false);
  assert.equal(nameTaken(cats(), 'אוכל', 'income'), false);
});

test('a rename is checked and marked; a new one renamed stays simply new', () => {
  assert.equal(renameCat(cats(), 'c1', '🍕', '  '), null);
  assert.equal(renameCat(cats(), 'nope', '🍕', 'x'), null);
  assert.deepEqual(renameCat(cats(), 'c1', '🍕', 'לינה'), { error: EDIT_TEXT.catTaken });
  assert.equal(ok(renameCat(cats(), 'c1', '🍕', 'אוכל'))[0]!.icon, '🍕'); // its own name is not taken
  const done = renameCat(cats(), 'c1', ' ', ' מסעדות ');
  assert.ok(done && 'cats' in done);
  const c = done.cats[0]!;
  assert.deepEqual([c.name, c.icon, c.origName], ['מסעדות', '📦', 'אוכל']);
  assert.equal(isRenamed(c), true);
  assert.equal(catTag(done.cats, c), EDIT_TEXT.tagRenamed);
  assert.equal(isRenamed({ ...c, name: 'אוכל', icon: '🍽️' }), false);
  assert.equal(isRenamed(ok(renameCat(cats(), 'c1', '🍕', 'אוכל'))[0]!), true); // the icon alone

  const added = addCat(cats(), 'expense', '🎫', 'כרטיסים', 1);
  assert.ok('cats' in added);
  const renamed = renameCat(added.cats, 'new-1', '🎟', 'הופעות');
  assert.ok(renamed && 'cats' in renamed);
  const n = renamed.cats.at(-1)!;
  assert.deepEqual([n.name, n.origName, n.icon, n.origIcon], ['הופעות', 'הופעות', '🎟', '🎟']);
  assert.equal(catTag(renamed.cats, n), EDIT_TEXT.tagNew);
});

test('deleting marks a saved category (with where to) and drops a new one; undo restores it', () => {
  const marked = markDeleted(cats(), 'c1', 'c2');
  assert.deepEqual(marked[0]!.deleted, { target: 'c2' });
  assert.equal(catTag(marked, marked[0]!), 'תימחק בשמירה · העסקאות יעברו ל"לינה"');
  assert.equal(catTag(markDeleted(cats(), 'c1', null), markDeleted(cats(), 'c1', null)[0]!), EDIT_TEXT.tagDeleted);
  assert.equal(pendingTargetOf(marked, 'c2')?.id, 'c1');
  assert.equal(pendingTargetOf(marked, 'c1'), null);
  assert.equal(catsChanged(marked), true);
  assert.deepEqual(undoDeleted(marked, 'c1'), cats());

  const added = addCat(cats(), 'expense', '🎫', 'כרטיסים', 1);
  assert.ok('cats' in added);
  assert.deepEqual(markDeleted(added.cats, 'new-1', null), cats());
});

test('the count leaves out deleted categories and kinds not tracked', () => {
  assert.equal(catCount(cats(), ['expense']), 2);
  assert.equal(catCount(cats(), ['expense', 'income']), 3);
  assert.equal(catCount(markDeleted(cats(), 'c1', null), ['expense']), 1);
});

test('where transactions can move is corrected by what is not saved yet', () => {
  const usage = { count: 4, alternatives: [{ id: 'c2', name: 'לינה (ישן)', icon: '🛏' }], blocked: null };
  // The server's alternative, with its name as it is now, and a new one too
  const added = addCat(ok(renameCat(cats(), 'c2', '🛏', 'מלון')), 'expense', '🎫', 'כרטיסים', 1);
  assert.ok('cats' in added);
  const c1 = added.cats[0]!;
  assert.deepEqual(deletionPlan(added.cats, c1, usage), {
    count: 4, blocked: null,
    alternatives: [{ id: 'c2', name: 'מלון', icon: '🛏' }, { id: 'new-1', name: 'כרטיסים', icon: '🎫' }],
  });
  // Never itself, even if offered
  assert.deepEqual(deletionPlan(cats(), cats()[0]!, { ...usage, alternatives: [{ id: 'c1', name: 'אוכל', icon: '🍽️' }, ...usage.alternatives] }).alternatives,
    [{ id: 'c2', name: 'לינה', icon: '📦' }]);
  // A category of another kind, or one the server does not offer, is not a target
  assert.deepEqual(deletionPlan(cats(), cats()[0]!, { ...usage, alternatives: [] }).alternatives, []);
  // A target marked for deletion is gone
  const gone = markDeleted(cats(), 'c2', null);
  const plan = deletionPlan(gone, gone[0]!, usage);
  assert.deepEqual(plan.alternatives, []);
  assert.equal(plan.blocked, 'זו קטגוריית ההוצאות האחרונה — בלעדיה אי אפשר לרשום עסקאות במחלקה הזאת. אפשר לשנות לה את השם במקום למחוק.');
});

test('blocked: the server\'s own reason first; nothing blocks with nowhere offered and nothing to move', () => {
  const plan = deletionPlan(cats(), cats()[2]!, { count: 0, alternatives: [], blocked: 'הסבר מהשרת' });
  assert.equal(plan.blocked, 'הסבר מהשרת');
  assert.equal(deletionPlan(cats(), cats()[2]!, { count: 0, alternatives: [], blocked: null }).blocked, null);
  const savings = catsFrom([{ id: 's1', type: 'savings', name: 'קרן', icon: '🏦' }]);
  assert.match(deletionPlan(savings, savings[0]!, { count: 1, alternatives: [{ id: 'x', name: 'x', icon: 'x' }], blocked: null }).blocked!, /^זו קטגוריית החיסכון האחרונה/);
  assert.match(deletionPlan(cats(), cats()[2]!, { count: 1, alternatives: [{ id: 'x', name: 'x', icon: 'x' }], blocked: null }).blocked!, /^זו קטגוריית ההכנסות האחרונה/);
});

test('the deletion question says how many transactions move', () => {
  assert.equal(deletionMessage(0), EDIT_TEXT.noTransactions);
  assert.equal(deletionMessage(1), 'יש בקטגוריה הזו עסקה אחת. לאיזו קטגוריה להעביר אותה?');
  assert.equal(deletionMessage(3), 'יש בקטגוריה הזו 3 עסקאות. לאיזו קטגוריה להעביר אותן?');
});

test('a save sends the details, the ownership, new, renamed, then deleted categories', () => {
  const form = { ...editForm(view), name: 'יוון' };
  let list = addCat(cats(), 'expense', '🎫', 'כרטיסים', 1);
  assert.ok('cats' in list);
  let next = renameCat(list.cats, 'c2', '🏨', 'מלון');
  assert.ok(next && 'cats' in next);
  let all = markDeleted(next.cats, 'c1', 'new-1');
  all = markDeleted(all, 'c3', null);
  const steps = saveSteps('p 1', form, was, 'unshare', all);
  assert.deepEqual(steps.map((s) => [s.kind, s.method, s.path]), [
    ['details', 'PUT', '/api/projects/p%201'],
    ['ownership', 'PUT', '/api/projects/p%201/unshare'],
    ['add', 'POST', '/api/projects/p%201/categories'],
    ['rename', 'PUT', '/api/projects/p%201/categories/c2'],
    ['delete', 'DELETE', '/api/projects/p%201/categories/c1?move_to=new-1'],
    ['delete', 'DELETE', '/api/projects/p%201/categories/c3'],
  ]);
  assert.deepEqual((steps[0] as { body: unknown }).body, editBody(form, was));
  assert.deepEqual((steps[2] as { body: unknown }).body, { name: 'כרטיסים', icon: '🎫', type: 'expense' });
  assert.deepEqual((steps[3] as { body: unknown }).body, { name: 'מלון', icon: '🏨' });
  // Renamed and then deleted: only deleted
  const both = markDeleted(ok(renameCat(cats(), 'c3', '💵', 'זיכויים')), 'c3', null);
  assert.deepEqual(saveSteps('p', form, was, null, both).map((s) => s.kind), ['details', 'delete']);
  // Nothing but the details when nothing else changed
  assert.deepEqual(saveSteps('p', form, was, null, cats()).map((s) => s.kind), ['details']);
  assert.equal(saveSteps('p', form, was, 'share', cats())[1]!.path, '/api/projects/p/share');
});

test('after each saved step only what is left would be sent again', () => {
  const list = addCat(cats(), 'expense', '🎫', 'כרטיסים', 1);
  assert.ok('cats' in list);
  const renamed = renameCat(list.cats, 'c2', '🏨', 'מלון');
  assert.ok(renamed && 'cats' in renamed);
  let all = markDeleted(renamed.cats, 'c1', 'new-1');
  const steps = saveSteps('p', editForm(view), was, null, all);
  const [details, add, rename, del] = steps;

  assert.equal(afterStep(all, details!), all);
  all = afterStep(all, add!, 'real-9');
  const made = all.find((c) => c.name === 'כרטיסים')!;
  assert.deepEqual([made.id, made.isNew], ['real-9', false]);
  assert.deepEqual(all[0]!.deleted, { target: 'real-9' }); // the deletion follows the new id
  assert.equal(afterStep(all, add!), all);                 // no id: nothing to take

  all = afterStep(all, rename!);
  assert.equal(isRenamed(all.find((c) => c.id === 'c2')!), false);
  all = afterStep(all, del!);
  assert.equal(all.some((c) => c.id === 'c1'), false);
  assert.deepEqual(saveSteps('p', editForm(view), was, null, all).map((s) => s.kind), ['details']);
});

test('the toast after deleting the project says how many transactions went with it', () => {
  assert.equal(deletedToast(0), 'הפרויקט נמחק');
  assert.equal(deletedToast(1), 'הפרויקט נמחק, ואיתו עסקה אחת');
  assert.equal(deletedToast(7), 'הפרויקט נמחק, ואיתו 7 עסקאות');
});
