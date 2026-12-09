// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  PROD_API_BASE,
  STAGING_API_BASE,
  TEST_API_BASE,
  apiBaseFor,
  isProductionHost,
  isTestHost,
} from "./apiHost.ts";

describe("store API by hostname", () => {
  it("live hosts use the live store, whatever the env says", () => {
    for (const h of [
      "momentspackaging.com",
      "www.momentspackaging.com",
      "staff.momentspackaging.com",
      "staging.momentspackaging.com",
      "STAFF.MomentsPackaging.com",
      "testshop.momentspackaging.com",
      "test-shop.momentspackaging.com",
      "a.shop-test.momentspackaging.com",
    ]) {
      assert.equal(apiBaseFor(h, "http://localhost:8080"), PROD_API_BASE, h);
      assert.equal(isProductionHost(h), true, h);
    }
  });
  it("test hosts use the test store", () => {
    for (const h of [
      "shop-test.momentspackaging.com",
      "staff-test.momentspackaging.com",
      "Staff-Test.momentspackaging.com",
      "crm-test.momentspackaging.com",
      "anything-test.momentspackaging.com",
    ]) {
      assert.equal(apiBaseFor(h, "http://localhost:8080"), TEST_API_BASE, h);
      assert.equal(isTestHost(h), true, h);
      assert.equal(isProductionHost(h), false, h);
    }
  });
  it("lookalikes are not test hosts", () => {
    assert.equal(isTestHost("shop-test.momentspackaging.com.evil.com"), false);
    assert.equal(isTestHost("shop-test.evil.com"), false);
    assert.equal(isTestHost("momentspackaging.com"), false);
    assert.equal(apiBaseFor("shop-test.evil.com", undefined), STAGING_API_BASE);
  });
  it("localhost and other hosts use the env value, else staging", () => {
    assert.equal(apiBaseFor("localhost", "http://localhost:8080"), "http://localhost:8080");
    assert.equal(apiBaseFor("localhost", undefined), STAGING_API_BASE);
    assert.equal(apiBaseFor("localhost", ""), STAGING_API_BASE);
    assert.equal(apiBaseFor("moments-staging.onrender.com"), STAGING_API_BASE);
    assert.equal(apiBaseFor(undefined, "http://x"), "http://x");
  });
});
