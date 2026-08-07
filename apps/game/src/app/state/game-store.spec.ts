import { TestBed } from '@angular/core/testing';
import { HOME, NEAR } from '@powerplay/engine';
import { GameStore } from './game-store';

describe('GameStore', () => {
  let store: GameStore;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    store = TestBed.inject(GameStore);
    store.loadFixture();
  });

  it('opens on the Phase 0 fixture', () => {
    expect(store.tick()).toBe(0);
    expect(store.systems().length).toBe(3);
    expect(store.builds().length).toBe(0);
    expect(store.credits()).toBe(5_000);
  });

  it('advances whole ticks', () => {
    store.advanceTicks(60);
    expect(store.tick()).toBe(60);
  });

  it('advances by elapsed milliseconds, carrying the remainder', () => {
    store.advanceBy(90_000);
    expect(store.tick()).toBe(1);
    store.advanceBy(30_000);
    expect(store.tick()).toBe(2);
  });

  it('publishes a new state identity on every advance, so computeds refire', () => {
    const before = store.state();
    store.advanceTicks(1);
    expect(store.state()).not.toBe(before);
  });

  it('banks Credits from Overflow once Stock reaches cap', () => {
    store.advanceTicks(2_000);
    expect(store.credits()).toBeGreaterThan(5_000);
  });

  it('commissions a Build into a System', () => {
    store.commission({ systemId: HOME, typeId: 'relay-post' });
    expect(store.builds().length).toBe(1);
    expect(store.builds()[0].systemId).toBe(HOME);
  });

  it('surfaces a rejected commission as an error rather than a thrown exception', () => {
    // Vela Minor produces Alloys but no Metals, which the Foundry requires.
    store.commission({ systemId: NEAR, typeId: 'alloy-foundry' });
    expect(store.builds().length).toBe(0);
    expect(store.lastError()).toContain('metals');
  });

  it('clears a previous error once a commission succeeds', () => {
    store.commission({ systemId: NEAR, typeId: 'alloy-foundry' });
    expect(store.lastError()).not.toBeNull();
    store.commission({ systemId: HOME, typeId: 'relay-post' });
    expect(store.lastError()).toBeNull();
  });

  describe('Forecast previews', () => {
    it('reads a commission without committing it', () => {
      const { forecast, problem } = store.previewCommission({
        systemId: HOME,
        typeId: 'relay-post',
      });

      expect(problem).toBeNull();
      expect(forecast?.ticksToComplete).toBeGreaterThan(0);
      // The preview must not touch the live world.
      expect(store.builds().length).toBe(0);
      expect(store.tick()).toBe(0);
    });

    it('leaves the live Credits untouched when the preview spends at market', () => {
      const before = store.credits();
      store.previewCommission({ systemId: HOME, typeId: 'alloy-foundry' });
      expect(store.credits()).toBe(before);
    });

    it('hands back the refusal rather than throwing, for a commission the rules reject', () => {
      const { forecast, problem } = store.previewCommission({
        systemId: NEAR,
        typeId: 'alloy-foundry',
      });

      expect(forecast).toBeNull();
      expect(problem).toContain('does not produce');
    });

    it('takes a reading without recording an error, since reading is not acting', () => {
      store.previewCommission({ systemId: NEAR, typeId: 'alloy-foundry' });
      expect(store.lastError()).toBeNull();
    });

    it('forecasts a Build already in flight', () => {
      store.commission({ systemId: HOME, typeId: 'relay-post' });
      const { forecast } = store.forecastFor(store.builds()[0].id);
      expect(forecast?.ticksToComplete).toBeGreaterThan(0);
      expect(store.tick()).toBe(0);
    });
  });

  it('resets to a fresh fixture', () => {
    store.advanceTicks(500);
    store.commission({ systemId: HOME, typeId: 'relay-post' });
    store.loadFixture();
    expect(store.tick()).toBe(0);
    expect(store.builds().length).toBe(0);
    expect(store.credits()).toBe(5_000);
  });
});
