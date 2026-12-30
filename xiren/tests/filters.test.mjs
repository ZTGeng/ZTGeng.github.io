import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  filterPeople,
  initialFilters,
  changeMode,
  toggleSeason,
  getTags,
  countWorks,
  sortPeople,
} from "../filters.mjs";

const data = JSON.parse(
  readFileSync(new URL("../data.json", import.meta.url), "utf8"),
);
const run = (changes) =>
  filterPeople(data.people, { ...initialFilters, ...changes });
const names = (people) => people.map((p) => p.name);

test("work counts include supporting credits, deduplicate IDs and sort without mutating input", () => {
  const sample = {
    id: "sample", name: "甲",
    participations: [
      { seasonId: "one", works: [
        { workId: "a", creditType: "个人署名" },
        { workId: "b", creditType: "助演" },
        { workId: "a", creditType: "小队署名" },
      ] },
      { seasonId: "two", works: [
        { workId: "c", creditType: "大团署名" },
        { workId: "a", creditType: "个人署名" },
      ] },
      { seasonId: "empty", works: [] },
    ],
  };
  const empty = { id: "empty", name: "乙", participations: [] };
  const tied = { ...sample, id: "tied", name: "丙" };
  assert.equal(countWorks(sample), 3);
  assert.equal(countWorks(sample, "one"), 2);
  assert.equal(countWorks(sample, "two"), 2);
  assert.equal(countWorks(sample, "empty"), 0);
  assert.equal(countWorks(empty), 0);
  const people = [empty, tied, sample];
  const sorted = sortPeople(people, "works");
  assert.deepEqual(sorted.slice(0, 2), [sample, tied].sort((a, b) => a.name.localeCompare(b.name, "zh-CN")));
  assert.equal(sorted[2], empty);
  assert.deepEqual(people, [empty, tied, sample]);
  assert.deepEqual(sortPeople(people, "name"), [...people].sort((a, b) => a.name.localeCompare(b.name, "zh-CN")));
});

test("initial state shows everyone, with no season restriction in any mode", () => {
  for (const mode of ["single", "all", "any"])
    assert.equal(run({ mode }).length, data.people.length);
});

test("all season subsets obey intersection and union semantics", () => {
  const ids = data.seasons.map((s) => s.id);
  for (let mask = 1; mask < 1 << ids.length; mask++) {
    const seasons = ids.filter((_, i) => mask & (1 << i));
    const sets = seasons.map((id) => new Set(names(run({ seasons: [id] }))));
    const expectedAll = names(data.people).filter((n) =>
      sets.every((set) => set.has(n)),
    );
    const expectedAny = names(data.people).filter((n) =>
      sets.some((set) => set.has(n)),
    );
    assert.deepEqual(names(run({ seasons, mode: "all" })), expectedAll);
    assert.deepEqual(names(run({ seasons, mode: "any" })), expectedAny);
  }
});

test("xi3 includes all teams, guest categories and explicit supporting credits", () => {
  const actors = run({ seasons: ["xi3"], role: "演员" });
  const guests = run({ seasons: ["xi3"], role: "嘉宾" });
  const participation = (p) => p.participations.find((a) => a.seasonId === "xi3");
  assert.equal(actors.length, 41);
  assert.equal(new Set(actors.flatMap((p) => participation(p).teams)).size, 20);
  assert.equal(guests.length, 17);
  assert.equal(guests.filter((p) => participation(p).roleDetails.includes("观众不代表")).length, 5);
  assert.equal(guests.filter((p) => participation(p).roleDetails.includes("后援团")).length, 12);
  assert.ok(names(actors).includes("张娜娜"));
  assert.ok(names(actors).includes("泰维"));
  assert.ok(!data.people.some((p) => ["娜娜", "张泰维"].includes(p.name)));
  const expected = {
    春游: ["王男", "王广", "土豆", "孔令美", "蛋蛋", "郝旭涛", "龚英杰", "张呈", "黄金豆"],
    铜首无欺: ["高海宝", "邓帅", "姜理潇", "王广"],
    鼓舞士气: ["土豆", "李飞", "王继续", "李昕季晔", "李明磊"],
    人生交换处: ["张呈", "雷淞然", "杨雨光", "李明磊", "高海宝", "刘思维", "邓帅", "胡博", "姜理潇"],
    锄妖记: ["王继续", "李昕季晔", "詹鑫", "闫佩伦"],
    黑枪: ["胡博", "蛋蛋", "王广", "王男", "詹鑫"],
    老大好: ["詹鑫", "姚尧", "邓帅", "张维威", "罗圣灯", "黄金豆"],
    海边的信: ["周铁男", "罗圣灯", "王男", "黄金豆"],
    助理来了: ["孔令美", "姜牟远健", "谢泳", "詹鑫", "土豆", "李飞", "郝旭涛", "龚英杰"],
    "35岁的我": ["张娜娜", "曹雪松", "刘洋", "高颖", "龚英杰", "谢泽成", "李川", "周放"],
    "新家，有儿女": ["李梓溪", "李殿尊", "周铁男", "姜理潇", "罗圣灯", "谢泳", "黄金豆", "姜牟远健"],
    "战斗吧！喵喵兽": ["宋木子", "黄金豆", "谢泽成", "罗圣灯", "姚尧", "胡博", "蛋蛋"],
    星际意外: ["周放", "谢泳", "李川", "蛋蛋", "李梓溪", "土豆", "姜牟远健"],
    白云苍: ["张维威", "李川", "王男", "张呈", "李嘉琦", "王继续", "闫佩伦"],
    "蒸汽，再争气！": ["李明磊", "杨雨光", "李嘉琦", "胡博", "闫佩伦", "张呈", "蛋蛋"],
    越冤狱大师: ["郝旭涛", "龚英杰", "王广", "胡博"],
    伪装着: ["谢泽成", "刘思维", "罗圣灯", "张维威", "李昕季晔", "谢泳", "雷淞然", "李殿尊", "郝旭涛"],
    柏林之家: ["闫佩伦", "李嘉琦", "王继续", "李昕季晔", "周铁男", "李殿尊", "宋木子"],
    成角儿: ["泰维", "郭喆", "宋木子", "高海宝"],
    再见前任: ["高颖", "刘洋", "李飞", "李川", "张维威", "姚尧", "李昕季晔", "李嘉琦"],
  };
  const works = data.works.filter((w) => w.seasonId === "xi3" && w.sourceTable === 1);
  assert.equal(works.length, 20);
  for (const work of works) {
    const cast = actors.filter((p) => participation(p).works.some((w) => w.workId === work.id));
    assert.deepEqual(names(cast).sort(), expected[work.title].sort());
    for (const p of cast) {
      const credit = participation(p).works.find((w) => w.workId === work.id);
      assert.equal(credit.creditType, participation(p).teams.includes(work.sourceCredit) ? "小队署名" : "助演");
    }
    assert.equal(work.id, `xi3-1-${work.sourceRow}`);
    assert.equal(work.sourceTable, 1);
    assert.deepEqual(Object.keys(work).sort(), ["id", "seasonId", "title", "episode", "sourceCredit", "sourceTable", "sourceRow", "sourceUrl"].sort());
  }
});

test("xi3 stage two credits include only the leading team and named supporting performers", () => {
  const expected = [
    ["爱神丘比特", "小力士", ["张呈", "雷淞然"], ["朱美吉", "刘思维", "松天硕", "李昕季晔", "王继续"]],
    ["御电行", "矮油不错", ["张维威", "李川"], ["孔令美", "李殿尊", "曹雪松", "李飞", "李逗逗"]],
    ["土豆学习法", "李真豆", ["土豆", "李飞"], ["罗圣灯", "周铁男", "闫佩伦", "詹鑫", "李梓溪"]],
    ["日心说", "小帅宝", ["高海宝", "邓帅", "姜理潇"], ["王广", "酷酷的滕", "王男", "曹雪松", "李殿尊"]],
    ["宝藏", "王王队", ["王男", "王广"], ["高超", "高越", "邓帅", "高海宝", "姜理潇"]],
    ["情深深，那蒙蒙", "俏嘉伦", ["闫佩伦", "李嘉琦"], ["周放", "李川", "杨雨光", "张维威", "孔令美", "李明磊", "曹雪松", "李殿尊"]],
    ["贼想教会你", "小放光明", ["李明磊", "杨雨光"], ["闫佩伦", "李嘉琦", "曹雪松"]],
    ["五亩良田", "心想思成", ["刘思维", "谢泽成"], ["雷淞然", "谢泳", "蛋蛋", "胡博", "松天硕", "郭喆"]],
  ];
  const works = data.works.filter((w) => w.seasonId === "xi3" && w.sourceTable === 2);
  assert.equal(works.length, 8);
  for (const [i, [title, team, leads, support]] of expected.entries()) {
    const work = works.find((w) => w.id === `xi3-2-${i + 1}`);
    assert.equal(work?.title, title);
    assert.equal(work.sourceCredit, team);
    assert.equal(work.sourceRow, i + 1);
    for (const [type, expectedNames] of [["小队署名", leads], ["助演", support]]) {
      const cast = data.people.filter((p) => p.participations.some((a) =>
        a.seasonId === "xi3" && a.works.some((c) => c.workId === work.id && c.creditType === type)));
      assert.deepEqual(names(cast).sort(), [...expectedNames].sort());
    }
    assert.deepEqual(Object.keys(work).sort(), ["id", "seasonId", "title", "episode", "sourceCredit", "sourceTable", "sourceRow", "sourceUrl"].sort());
  }
});

test("single mode replaces selection, deselects on a second click, and clamps multi-selection", () => {
  let f = toggleSeason(initialFilters, "yixi");
  f = toggleSeason(f, "erxi");
  assert.deepEqual(f.seasons, ["erxi"]);
  assert.deepEqual(toggleSeason(f, "erxi").seasons, []);
  assert.deepEqual(
    changeMode({ ...f, seasons: ["yixi", "erxi"], mode: "any" }, "single")
      .seasons,
    ["yixi"],
  );
});

test("role is evaluated within selected seasons; guest and actor roles may coexist", () => {
  assert.ok(names(run({ seasons: ["yixi"], role: "演员" })).includes("金靖"));
  assert.ok(!names(run({ seasons: ["xi1"], role: "演员" })).includes("金靖"));
  assert.ok(names(run({ seasons: ["xi1"], role: "嘉宾" })).includes("金靖"));
  assert.ok(
    names(
      run({ seasons: ["erxi", "xi1"], mode: "all", role: "演员" }),
    ).includes("土豆"),
  );
});

test("custom tags, gender, search and seasons compose, including manually edited female data", () => {
  const sample = structuredClone(data.people.find((p) => p.name === "土豆"));
  sample.gender = "女";
  sample.tags.push("我的收藏");
  const f = {
    ...initialFilters,
    mode: "all",
    seasons: ["yixi", "erxi"],
    role: "演员",
    gender: "女",
    tag: "我的收藏",
    query: "胖达人",
  };
  assert.equal(filterPeople([sample], f).length, 1);
  assert.equal(filterPeople([sample], { ...f, gender: "男" }).length, 0);
  assert.ok(getTags([sample]).includes("我的收藏"));
  assert.ok(names(run({ query: " 鑫仔 " })).includes("詹鑫"));
  assert.ok(names(run({ query: "铁男" })).includes("周铁男"));
  assert.equal(run({ query: "不存在的演员名字" }).length, 0);
});

test("every participation and work reference is valid, unique, and season-consistent", () => {
  assert.equal(new Set(data.people.map((p) => p.id)).size, data.people.length);
  assert.equal(
    new Set(data.people.map((p) => p.name)).size,
    data.people.length,
  );
  const works = new Map(data.works.map((w) => [w.id, w]));
  const referenced = new Set();
  assert.equal(works.size, data.works.length);
  for (const p of data.people) {
    assert.equal(typeof p.gender, "string"); // Gender remains manually editable.
    assert.equal(
      new Set(p.participations.map((a) => a.seasonId)).size,
      p.participations.length,
    );
    for (const a of p.participations) {
      const season = data.seasons.find((s) => s.id === a.seasonId);
      assert.ok(season);
      assert.ok(p.tags.includes(season.tag));
      assert.equal(new Set(a.works.map((w) => w.workId)).size, a.works.length);
      for (const r of a.roles) assert.ok(p.tags.includes(r));
      for (const w of a.works) {
        assert.equal(works.get(w.workId)?.seasonId, a.seasonId);
        referenced.add(w.workId);
      }
    }
  }
  assert.equal(referenced.size, works.size);
  assert.equal(data.unresolvedCredits.length, 0);
});

test("source coverage includes all performance-table rows and supplemented opening teams", () => {
  const sources = JSON.parse(
    readFileSync(new URL("../sources.json", import.meta.url), "utf8"),
  );
  const columns = {
    yixi: [3, 4, 4, 4, 4, 3, 3],
    erxi: [2, 3, 3, 4, 2],
    xi1: [2, 2, 2, 2, 2, 3],
    xi2: [2, 4, 4, 3, 2, 2],
    xi3: [2, 2],
  };
  for (const s of sources) {
    for (const [i, col] of columns[s.seasonId].entries()) {
      const tableIndex = i + 1;
      const sourceRows = s.tables.find((t) => t.index === tableIndex).rows;
      for (const [rowIndex, row] of sourceRows.entries()) {
        if (/^《.+》$/.test(row[col]))
          assert.ok(
            data.works.some(
              (w) =>
                w.seasonId === s.seasonId &&
                w.sourceTable === tableIndex &&
                w.sourceRow === rowIndex,
            ),
            `${s.seasonId} table ${tableIndex} row ${rowIndex}`,
          );
      }
    }
  }
  const lei = data.people.find((p) => p.name === "雷淞然");
  assert.ok(
    lei.participations
      .find((p) => p.seasonId === "erxi")
      .teams.includes("小心打雷"),
  );
  assert.ok(
    !data.people.some((p) =>
      ["就这个呀", "壮哈兄弟", "三板大斧子"].includes(p.name),
    ),
  );
  assert.ok(
    data.people.find((p) => p.name === "张娜娜").participations.length === 4,
  );
  for (const seasonId of ["erxi", "xi2"])
    assert.ok(
      data.people
        .find((p) => p.name === "那英")
        .participations.some((p) => p.seasonId === seasonId),
    );
  const finale = data.works.find((w) => w.title === "花园网吧");
  assert.ok(
    finale &&
      data.people
        .find((p) => p.name === "王天放")
        .participations.find((p) => p.seasonId === "xi2")
        .works.some((w) => w.workId === finale.id),
  );

  const xi1CollaborationWorks = data.works.filter(
    (w) => w.seasonId === "xi1" && [3, 4].includes(w.sourceTable),
  );
  assert.equal(xi1CollaborationWorks.length, 18);
  for (const work of xi1CollaborationWorks) {
    const group = work.sourceCredit.split("（")[0];
    const creditedMembers = data.people.filter((person) =>
      person.participations.some((part) =>
        part.works.some(
          (item) => item.workId === work.id && item.creditType === "大团署名",
        ),
      ),
    );
    assert.ok(creditedMembers.length > 0, `${work.title}: ${group}`);
    for (const member of creditedMembers) {
      const participation = member.participations.find(
        (part) => part.seasonId === "xi1",
      );
      assert.ok(
        participation.groups.includes(group),
        `${work.title}: ${member.name}`,
      );
    }
  }
});
