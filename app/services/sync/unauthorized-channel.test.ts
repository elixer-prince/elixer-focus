import { emitUnauthorized, onUnauthorized } from "./unauthorized-channel";

describe("unauthorized-channel", () => {
  let cleanups: Array<() => void> = [];

  afterEach(() => {
    cleanups.forEach((cleanup) => cleanup());
    cleanups = [];
    jest.clearAllMocks();
  });

  it("calls every subscribed listener when an unauthorized event is emitted", () => {
    const first = jest.fn();
    const second = jest.fn();
    cleanups.push(onUnauthorized(first), onUnauthorized(second));

    emitUnauthorized();

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("stops calling a listener after its unsubscribe runs", () => {
    const listener = jest.fn();
    const unsubscribe = onUnauthorized(listener);
    cleanups.push(unsubscribe);

    emitUnauthorized();
    unsubscribe();
    emitUnauthorized();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not throw when emitting with no subscribers", () => {
    expect(() => emitUnauthorized()).not.toThrow();
  });

  it("keeps listeners independent so removing one leaves the other active", () => {
    const kept = jest.fn();
    const removed = jest.fn();
    const removeRemoved = onUnauthorized(removed);
    cleanups.push(onUnauthorized(kept));

    removeRemoved();
    emitUnauthorized();

    expect(removed).not.toHaveBeenCalled();
    expect(kept).toHaveBeenCalledTimes(1);
  });
});
