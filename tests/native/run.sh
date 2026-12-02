#!/bin/bash
# Compiles and runs the reminder-rule tests on a plain JDK.
set -e
cd "$(dirname "$0")/../.."
out=$(mktemp -d)
javac -d "$out" android-app/native/java/ReminderCore.java tests/native/ReminderCoreTest.java 2>&1 | grep -v "^Picked up" || true
java -cp "$out" com.atharva.dailylog.ReminderCoreTest 2>&1 | grep -v "^Picked up"
