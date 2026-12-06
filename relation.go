package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strings"
)

//go:embed ontology/relations.json
var rulesJSON []byte

type relationRule struct {
	Class    string
	Roles    []string
	Required [][]string
	Single   []string
	Strict   bool
	Mode     string
}

var rules = func() map[string]relationRule {
	var m map[string]relationRule
	if e := json.Unmarshal(rulesJSON, &m); e != nil {
		panic(e)
	}
	return m
}()

func valid(f Fact) error {
	u, e := url.Parse(f.Source)
	if f.ID == "" || strings.TrimSpace(f.Title) == "" || e != nil || u.Scheme != "https" || u.Host == "" || len(f.Participants) < 2 {
		return fmt.Errorf("invalid fact %q", f.ID)
	}
	r, ok := rules[f.Kind]
	if !ok {
		return fmt.Errorf("unknown kind %s", f.Kind)
	}
	roles := map[string]int{}
	ids := map[string]bool{}
	for _, a := range f.Participants {
		if a.ID == "" || strings.TrimSpace(a.Name) == "" || !slices.Contains(r.Roles, a.Role) {
			return fmt.Errorf("invalid participant in %s", f.ID)
		}
		roles[a.Role]++
		ids[a.ID] = true
	}
	if len(ids) < 2 {
		return fmt.Errorf("fact %s has fewer than two artists", f.ID)
	}
	for _, group := range r.Required {
		found := false
		for _, role := range group {
			found = found || roles[role] > 0
		}
		if !found {
			return fmt.Errorf("missing required role %v in %s", group, f.ID)
		}
	}
	for _, role := range r.Single {
		if roles[role] != 1 {
			return fmt.Errorf("expected one %s in %s", role, f.ID)
		}
	}
	return nil
}

func classify(kind, a, b string, strict bool) (string, bool) {
	r, ok := rules[kind]
	if !ok || (strict && !r.Strict) || !slices.Contains(r.Roles, a) || !slices.Contains(r.Roles, b) {
		return "", false
	}
	if r.Mode == "cross" {
		return kind, a != b
	}
	if a == "producer" && b == "producer" {
		return "", false
	}
	if a == "producer" || b == "producer" {
		return "production", true
	}
	if a == "featured" || b == "featured" {
		return "featured", true
	}
	return kind, true
}

//go:embed ontology/categories.json
var categoryJSON []byte
var categoryBits = func() map[string]int {
	var categories map[string]struct {
		Bit   int
		Kinds []string
	}
	if err := json.Unmarshal(categoryJSON, &categories); err != nil {
		panic(err)
	}
	result := map[string]int{}
	for _, c := range categories {
		for _, k := range c.Kinds {
			result[k] = c.Bit
		}
	}
	return result
}()

//go:embed ontology/exclusions.json
var exclusionsJSON []byte
var exclusions = func() struct {
	Artists           map[string]string
	RecordingPrefixes []string `json:"recording_prefixes"`
	JunkNames         []string `json:"junk_names"`
} {
	var p struct {
		Artists           map[string]string
		RecordingPrefixes []string `json:"recording_prefixes"`
		JunkNames         []string `json:"junk_names"`
	}
	if err := json.Unmarshal(exclusionsJSON, &p); err != nil {
		panic(err)
	}
	return p
}()

func excludedArtist(id string) bool {
	_, ok := exclusions.Artists[id]
	return ok
}

// policyKey normalises a name or title for exclusion-policy comparisons the
// same way the Python bulk path's key() does: NFKC, casefold, whitespace
// collapsed. Go's strings.ToLower performs neither compatibility
// decomposition nor the ß/ẞ and final-sigma case folds, so those two folds
// are applied explicitly and compatibility characters are the residual gap;
// golang.org/x/text cannot close it without generating go.sum hashes (H4).
func policyKey(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	s = strings.ToLower(s)
	s = strings.ReplaceAll(s, "ß", "ss")
	s = strings.ReplaceAll(s, "ς", "σ")
	return s
}

var junkNames = func() map[string]bool {
	result := map[string]bool{}
	for _, name := range exclusions.JunkNames {
		result[policyKey(name)] = true
	}
	return result
}()

func excludedName(name string) bool {
	return junkNames[policyKey(name)]
}
func excludedRecording(kind, title string) bool {
	if kind != "recording" && kind != "performance" {
		return false
	}
	title = policyKey(title)
	for _, prefix := range exclusions.RecordingPrefixes {
		if strings.HasPrefix(title, policyKey(prefix)) {
			return true
		}
	}
	return false
}
