const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { transformSync } = require('esbuild');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => {
  module._compile(transformSync(fs.readFileSync(filename, 'utf8'), { loader: ext === '.tsx' ? 'tsx' : 'ts', jsx: 'automatic', format: 'cjs' }).code, filename);
};

const React = require('react');
const { act, create } = require('react-test-renderer');
const { TournamentProvider, useTournament } = require('../src/context/TournamentContext.tsx');
const { CreateEvent } = require('../src/components/CreateEvent.tsx');
const { SetWeightClasses } = require('../src/components/SetWeightClasses.tsx');
const { AthleteRegistration } = require('../src/components/AthleteRegistration.tsx');
const { MedalResults } = require('../src/components/MedalResults.tsx');
const { validEvent, validAthlete } = require('../src/lib/validation.ts');
const { generateDrawing, changeMatch, getCategoryWinners } = require('../src/lib/tournament.ts');

function textOf(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return node?.children ? textOf(node.children) : '';
}

function mount(seed, child) {
  const data = new Map(Object.entries(seed ?? {}));
  global.localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  global.window = { Event, dispatchEvent: () => {}, confirm: () => true };
  let context;
  function Probe() { context = useTournament(); return null; }
  let renderer;
  act(() => { renderer = create(React.createElement(TournamentProvider, null, React.createElement(Probe), child)); });
  return { data, renderer, get context() { return context; }, unmount: () => act(() => renderer.unmount()) };
}

test('custom age can be created, configured, registered, validated, and shown in results', () => {
  let navigation;
  const eventForm = mount({}, React.createElement(CreateEvent, { onNavigate: (...args) => { navigation = args; } }));
  const root = eventForm.renderer.root;
  const setInput = (placeholder, value) => {
    const input = root.findAllByType('input').find(item => item.props.placeholder === placeholder);
    assert.ok(input, `input ${placeholder} exists`);
    act(() => input.props.onChange({ target: { value } }));
  };
  setInput('e.g., National Kurash Championship 2024', 'Custom Age Test');
  setInput('Organization name', 'Test Organizer');
  setInput('City, Venue', 'Test Venue');
  const date = root.findByProps({ type: 'date' });
  act(() => date.props.onChange({ target: { value: '2026-11-27' } }));
  setInput('Contoh: Pra-Cadet, Veteran, U-21', 'Veteran');
  const addCustom = root.findAllByType('button').find(button => textOf(button).includes('Tambahkan'));
  assert.ok(addCustom);
  act(() => addCustom.props.onClick());
  const checkboxes = root.findAllByType('input').filter(input => input.props.type === 'checkbox');
  assert.equal(checkboxes[3].props.checked, true, 'the new age category is selected');
  act(() => checkboxes[4].props.onChange()); // Male
  act(() => root.findByType('form').props.onSubmit({ preventDefault() {} }));

  const event = eventForm.context.events[0];
  assert.ok(event);
  assert.deepEqual(event.ageCategories, ['Veteran']);
  assert.equal(navigation[0], 'set-weight-classes');
  assert.equal(validEvent(event), true);
  eventForm.unmount();

  const weightPage = mount({ kurash_events: JSON.stringify([event]) }, React.createElement(SetWeightClasses, { eventId: event.id, onNavigate: () => {} }));
  assert.ok(weightPage.renderer.root.findAllByType('button').some(button => textOf(button).replace(/\s+/g, ' ').includes('Veteran Male')));
  const weightInput = weightPage.renderer.root.findAllByType('input').find(input => input.props.placeholder === 'e.g., -60, -66, -73, +100');
  act(() => weightInput.props.onChange({ target: { value: '-73' } }));
  act(() => weightPage.renderer.root.findAllByType('button').find(button => textOf(button).trim() === 'Add').props.onClick());
  const configuredEvent = weightPage.context.getEvent(event.id);
  assert.deepEqual(configuredEvent.weightClasses['Veteran-Male'], ['-73']);
  weightPage.unmount();

  const registration = mount({ kurash_events: JSON.stringify([configuredEvent]) }, React.createElement(AthleteRegistration, { eventId: event.id, onNavigate: () => {} }));
  assert.ok(registration.renderer.root.findAllByType('option').some(option => option.props.value === 'Veteran'));
  const athlete = { id: 'athlete-1', eventId: event.id, name: 'Test Veteran', gender: 'Male', ageCategory: 'Veteran', country: 'Indonesia', province: '', club: 'Test Club', weightClass: '-73', categoryKey: 'Veteran-Male--73' };
  assert.equal(validAthlete(athlete), true);
  registration.unmount();

  const drawing = generateDrawing(event.id, athlete.categoryKey, [athlete, { ...athlete, id: 'athlete-2', name: 'Second Veteran' }], false, true, 1);
  let completed = changeMatch(drawing, drawing.matches[0].id, 'start');
  completed = changeMatch(completed, drawing.matches[0].id, 'finish', 'blue');
  const winners = [getCategoryWinners(completed)];
  const results = create(React.createElement(MedalResults, { winners }));
  assert.ok(textOf(results.toJSON()).includes('Veteran'));
  results.unmount();
});
