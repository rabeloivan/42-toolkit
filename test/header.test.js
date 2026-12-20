const test = require("node:test");
const assert = require("node:assert/strict");
const { renderHeader, updateHeader, supportsLanguage } = require("../src/header");

const info = {
    filename: "ft_example.c",
    user: "login",
    email: "login@student.42.fr",
    createdAt: "1970/01/01 00:00:00",
    createdBy: "login",
    updatedAt: "1970/01/01 00:00:00"
};

const C_HEADER = [
    "/* ************************************************************************** */",
    "/*                                                                            */",
    "/*                                                        :::      ::::::::   */",
    "/*   ft_example.c                                       :+:      :+:    :+:   */",
    "/*                                                    +:+ +:+         +:+     */",
    "/*   By: login <login@student.42.fr>                +#+  +:+       +#+        */",
    "/*                                                +#+#+#+#+#+   +#+           */",
    "/*   Created: 1970/01/01 00:00:00 by login             #+#    #+#             */",
    "/*   Updated: 1970/01/01 00:00:00 by login            ###   ########.fr       */",
    "/*                                                                            */",
    "/* ************************************************************************** */"
];

test("renders the standard C header", () => {
    assert.deepEqual(renderHeader("c", info), C_HEADER);
});

test("every language gets 11 lines of the right width", () => {
    for (const [language, width] of [["c", 80], ["cpp", 80], ["makefile", 80], ["ocaml", 80], ["python", 79]]) {
        const lines = renderHeader(language, info);
        assert.equal(lines.length, 11);
        assert.ok(lines.every((line) => line.length === width), language);
    }
});

test("long values never break the box", () => {
    const lines = renderHeader("c", {
        ...info,
        filename: "f".repeat(100) + ".c",
        user: "u".repeat(60),
        createdBy: "u".repeat(60),
        email: "e".repeat(60) + "@student.42.fr"
    });
    assert.ok(lines.every((line) => line.length === 80));
    assert.ok(lines.every((line, i) => line.slice(50) === C_HEADER[i].slice(50)));
});

test("an author that does not fit falls back to the email alone", () => {
    const email = "a-long-login@student.42campus.com";
    const line = renderHeader("c", { ...info, user: "a-long-login", email })[5];
    assert.ok(line.startsWith(`/*   By: ${email} `));
});

test("updating keeps the creation data and refreshes the rest", () => {
    const now = { ...info, filename: "renamed.c", user: "user", email: "user@student.42.fr", updatedAt: "1970/01/02 00:00:00" };
    const updated = updateHeader([...C_HEADER, "", "int\tx;"], "c", now);
    assert.equal(updated.length, 11);
    assert.equal(updated[7], C_HEADER[7]);
    assert.match(updated[3], /renamed\.c/);
    assert.match(updated[5], /By: user <user@student\.42\.fr>/);
    assert.match(updated[8], /Updated: 1970\/01\/02 00:00:00 by user /);
});

test("an 80-column Python header becomes 79 columns and keeps its creation data", () => {
    const old = renderHeader("makefile", { ...info, createdBy: "first" });
    const updated = updateHeader(old, "python", info);
    assert.ok(updated.every((line) => line.length === 79));
    assert.match(updated[7], /Created: 1970\/01\/01 00:00:00 by first /);
});

test("text that is not a header is left alone", () => {
    assert.equal(updateHeader([], "c", info), null);
    assert.equal(updateHeader(["int\tmain(void)"], "c", info), null);
    assert.equal(updateHeader(Array(12).fill("x".repeat(80)), "c", info), null);
    assert.equal(updateHeader(C_HEADER.slice(0, 10), "c", info), null);
});

test("knows which languages have a header", () => {
    assert.ok(supportsLanguage("c"));
    assert.ok(supportsLanguage("makefile"));
    assert.ok(!supportsLanguage("json"));
    assert.ok(!supportsLanguage("toString"));
});
