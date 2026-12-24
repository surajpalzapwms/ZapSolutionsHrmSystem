// src/components/common/Dropdown.jsx
import React, { useState, useRef, useEffect, useMemo, memo } from "react";
import { ChevronDown, ChevronUp, Search } from "lucide-react";

// Lists longer than this get a search box (e.g. the staff picker).
const SEARCH_THRESHOLD = 8;

// PERFORMANCE: every Dropdown on a page used to keep its own document-wide
// "mousedown" listener for its whole life, even while closed — a page with
// many dropdowns ran all of them on every click anywhere. The listener is now
// attached only while the list is open. The component is memoized, so it
// doesn't re-render when its parent re-renders with the same props.
const NO_OPTIONS = [];

const Dropdown = ({
  value,
  onChange,
  options = NO_OPTIONS,
  placeholder = "Select...",
  disabled = false,
  error = false,
  className = "",
  label = "",
  required = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const dropdownRef = useRef(null);
  const searchRef = useRef(null);
  const list = options || NO_OPTIONS;
  const searchable = list.length > SEARCH_THRESHOLD;

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Fresh search each time the list opens; focus the box for typing.
  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    if (searchable) requestAnimationFrame(() => searchRef.current?.focus());
  }, [isOpen, searchable]);

  const selectedOption = useMemo(
    () => list.find((opt) => opt.value === value),
    [list, value],
  );

  const visibleOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((opt) => String(opt.label ?? "").toLowerCase().includes(q));
  }, [list, query]);

  return (
    <div className={`flex flex-col ${className}`}>
      {label && (
        <label className="text-sm font-medium text-gray-700 mb-1">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setIsOpen((o) => !o)}
          className={`w-full border rounded-md px-3 py-2 text-left focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-100 flex justify-between items-center ${
            disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-gray-400"
          } ${error ? "border-red-500" : "border-gray-300"} ${!value ? "text-gray-500" : "text-gray-900"}`}
        >
          <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
          {!disabled && (
            <span className="text-gray-400 flex-shrink-0 ml-2">
              {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </span>
          )}
        </button>
        {isOpen && !disabled && (
          <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg">
            {searchable && (
              <div className="flex items-center gap-2 border-b border-gray-200 px-3 py-2">
                <Search size={14} className="text-gray-400 flex-shrink-0" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter picks the only / first enabled match.
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const first = visibleOptions.find((o) => !o.disabled);
                      if (first) {
                        onChange(first.value);
                        setIsOpen(false);
                      }
                    }
                  }}
                  placeholder="Search…"
                  className="w-full text-sm outline-none bg-transparent"
                />
              </div>
            )}
            <div className="max-h-60 overflow-y-auto">
              {visibleOptions.length === 0 ? (
                <div className="px-3 py-2 text-gray-500 text-sm">
                  {list.length === 0 ? "No options available" : "No matches"}
                </div>
              ) : (
                visibleOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      if (!option.disabled) {
                        onChange(option.value);
                        setIsOpen(false);
                      }
                    }}
                    disabled={option.disabled}
                    className={`w-full px-3 py-2 text-left hover:bg-indigo-50 transition-colors ${
                      value === option.value ? "bg-indigo-100 text-indigo-900 font-medium" : "text-gray-900"
                    } ${option.disabled ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {option.label}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
};

export default memo(Dropdown);
