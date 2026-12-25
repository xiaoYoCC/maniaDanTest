set -e
BT=$(ls -d $ANDROID_HOME/build-tools/* | sort -V | tail -n 1)
JAR=$(ls -d $ANDROID_HOME/platforms/android-* | sort -V | tail -n 1)/android.jar
mkdir -p lib classes dex
for a in api provider aidl shared; do
  curl -fsSL -o lib/$a.aar https://repo1.maven.org/maven2/dev/rikka/shizuku/$a/13.1.5/$a-13.1.5.aar
  unzip -p lib/$a.aar classes.jar > lib/$a.jar
done
javac -encoding utf-8 -source 8 -target 8 -classpath $JAR:$(ls lib/*.jar | tr '\n' ':') -d classes src/*.java
$BT/d8 --min-api 26 --lib $JAR --output dex $(find classes -name '*.class') lib/*.jar
V=1.$(( ${GITHUB_RUN_NUMBER:-46} - 28 )); sed "s/android:versionName=\"[^\"]*\"/android:versionName=\"$V\"/;s/android:versionCode=\"[^\"]*\"/android:versionCode=\"${GITHUB_RUN_NUMBER:-46}\"/" AndroidManifest.xml > manifest.xml
$BT/aapt2 link -o base.apk -I $JAR --manifest manifest.xml --min-sdk-version 26 --target-sdk-version 34 -A assets
zip -qj base.apk dex/classes.dex
$BT/zipalign -f 4 base.apk aligned.apk
if [ -n "$KEYSTORE_B64" ]; then echo "$KEYSTORE_B64" | base64 -d > k.jks; else keytool -genkeypair -keystore k.jks -storepass 123456 -keypass 123456 -alias a -keyalg RSA -keysize 2048 -validity 9999 -dname CN=a; fi
$BT/apksigner sign --ks k.jks --ks-pass pass:123456 --out maniadan.apk aligned.apk
