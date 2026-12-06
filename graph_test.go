package main

import (
	"strings"
	"testing"
)

func TestOriginalChain(t *testing.T) {
	db, e := openGraph(":memory:")
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	for i := 0; i < 2; i++ {
		if n, e := loadFile(db, "corpus/curated.jsonl"); e != nil || n != 4 {
			t.Fatalf("import: %d %v", n, e)
		}
	}
	var n int
	db.QueryRow("SELECT count(*) FROM fact").Scan(&n)
	if n != 4 {
		t.Fatal(n)
	}
	a, e := resolve(db, "Tom Morello")
	if e != nil {
		t.Fatal(e)
	}
	b, e := resolve(db, "David Bowie")
	if e != nil {
		t.Fatal(e)
	}
	for _, tt := range []struct {
		max    int
		strict bool
		reason string
	}{{7, false, ""}, {2, false, "limit"}, {7, true, "disconnected"}} {
		p, reason, e := find(db, a, b, tt.max, tt.strict)
		if e != nil || reason != tt.reason {
			t.Fatalf("%+v: %v %v", tt, p, e)
		}
		if reason == "" && (len(p) != 3 || p[2].Kind != "tribute") {
			t.Fatal(p)
		}
	}
	p, reason, e := find(db, b, a, 7, false)
	if e != nil || reason != "" || len(p) != 3 {
		t.Fatalf("reverse: %v %v", p, e)
	}
	if _, e = ingest(db, strings.NewReader("bad")); e == nil {
		t.Fatal("accepted invalid corpus")
	}
}

func TestFeatureJoinPhrase(t *testing.T) {
	for _, s := range []string{" feat. ", " featuring ", " ft. "} {
		if !featured(s) {
			t.Fatal(s)
		}
	}
	if featured(" with ") {
		t.Fatal("with is not explicit featuring")
	}
}
