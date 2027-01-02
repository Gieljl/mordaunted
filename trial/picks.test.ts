import { OF_MOMENT, PICKS, addressOf, pickOf } from "./picks";

const all = PICKS.flatMap((group) => group.picks);
const named = (name: string) => all.find((pick) => pick.name === name)!;

describe("the moments a tester picks from", () => {
  it("names each moment once, and each says where it opens", () => {
    expect(new Set(all.map((pick) => pick.name)).size).toBe(all.length);
    expect(new Set(all.map((pick) => pick.query)).size).toBe(all.length);
    for (const pick of all) {
      const says = new URLSearchParams(pick.query);
      expect(says.get("at"), pick.name).toBeTruthy();
      // Nothing but the moment: the battlefield and the side are picked beside it.
      expect([...says.keys()].filter((key) => !OF_MOMENT.includes(key)), pick.name).toEqual([]);
    }
  });

  it("finds the moment an address is at", () => {
    expect(pickOf(new URLSearchParams("at=orders&map=osgiliath"))).toBe(named("Your orders"));
    // The one that says most of it.
    expect(pickOf(new URLSearchParams("at=dice"))).toBe(named("Your attack"));
    expect(pickOf(new URLSearchParams("side=1&dice=blast&at=dice"))).toBe(named("Your Blast, on more than one unit"));
    expect(pickOf(new URLSearchParams("at=computer&round=6"))).toBe(named("Late in a battle"));
    expect(pickOf(new URLSearchParams("at=computer&round=2"))).toBe(named("A battle in progress"));
    // An address without a moment, or with one the list does not have.
    expect(pickOf(new URLSearchParams("map=wold"))).toBeNull();
    expect(pickOf(new URLSearchParams("at=somewhere"))).toBeNull();
  });

  it("makes the address of a moment from the one the page has", () => {
    const now = new URLSearchParams("at=dice&dice=foe&result=hit&round=4&tap=.md-hex&world=ww2&map=osgiliath");
    // What the address said of its moment goes, the rest stays.
    expect(String(addressOf(named("Your bid"), now))).toBe("world=ww2&map=osgiliath&at=bid");
    // A battlefield and a side go with it, or are taken out.
    expect(String(addressOf(named("Your bid"), now, { map: "wold", side: "1" }))).toBe("world=ww2&map=wold&side=1&at=bid");
    expect(String(addressOf(named("Your bid"), now, { map: "", side: "" }))).toBe("world=ww2&at=bid");
    expect(String(addressOf(named("Late in a battle"), new URLSearchParams(), { map: "wold" }))).toBe("map=wold&at=computer&round=6");
    // A moment that only its own battlefield and side get to takes no other.
    expect(String(addressOf(named("Rouse the Ents"), now, { map: "osgiliath", side: "1" }))).toBe("world=ww2&at=rouse");
    expect(now.get("at")).toBe("dice");
  });
});
