import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/AcademyPage.tsx', import.meta.url), 'utf8');
const view = source.slice(source.indexOf('function LessonView('));

test('the completion panel follows the practice and its explanation, rather than hiding above the board', () => {
  const practice = view.indexOf('<div className="lesson-practice">');
  const gain = view.indexOf('lesson.practice.gain[locale]');
  const panel = view.indexOf('<section className="lesson-next"');
  assert.ok(practice >= 0 && gain > practice && panel > gain);
  const panelBody = view.slice(panel, view.indexOf('</section>', panel));
  assert.ok(panelBody.includes('t("academy.markComplete")'), 'visible completed marker');
  assert.ok(panelBody.includes('target.lesson.title[locale]'), 'next lesson title');
  assert.ok(panelBody.includes('onOpenLesson(target.lesson.id)'), 'direct next lesson action');
  assert.ok(panelBody.includes('onClick={onBack}'), 'return path next to the action');
});

test('finishing scrolls and focuses the completion action, including a completed lesson solved again', () => {
  assert.ok(view.includes('if (!done || !justFinished) return;'));
  assert.ok(view.includes('scrollIntoView({ block: "center", behavior: "smooth" })'));
  assert.ok(view.includes('.focus({ preventScroll: true })'));
  assert.ok(view.includes('setJustFinished(true);'));
  assert.ok(view.includes('if (ok) complete();'));
});

test('the bounded lesson column is centered without reducing the board size', () => {
  assert.ok(view.includes('style={{ marginInline: "auto", width: "100%" }}'));
  assert.ok(!view.includes('maxWidth:'), 'keep the existing lesson and board measures');
});

test('changing the lesson remounts its board, selection and result state', () => {
  assert.match(source, /<LessonView\s+key=\{open\.id\}/);
});
