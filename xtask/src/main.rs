use semver::Version;
use serde_json::{Value, json};
use std::{
    env, fs,
    path::{Path, PathBuf},
    process::Command,
};
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

struct Target {
    name: &'static str,
    key: &'static str,
    bundle: &'static str,
    extension: &'static str,
}
const TARGETS: [Target; 4] = [
    Target {
        name: "windows",
        key: "windows-x86_64",
        bundle: "nsis",
        extension: "-setup.exe",
    },
    Target {
        name: "linux",
        key: "linux-x86_64",
        bundle: "appimage",
        extension: ".AppImage",
    },
    Target {
        name: "macos",
        key: "darwin-aarch64",
        bundle: "app",
        extension: ".app.tar.gz",
    },
    Target {
        name: "macos-intel",
        key: "darwin-x86_64",
        bundle: "app",
        extension: ".app.tar.gz",
    },
];
impl Target {
    fn asset(&self, version: &Version) -> String {
        format!("MidwayEquipment-{version}-{}{}", self.key, self.extension)
    }
}
fn output(cmd: &mut Command) -> Result<String> {
    let result = cmd.output()?;
    if !result.status.success() {
        return Err(String::from_utf8_lossy(&result.stderr).into_owned().into());
    }
    Ok(String::from_utf8(result.stdout)?.trim().to_owned())
}
fn run(cmd: &mut Command) -> Result<()> {
    let status = cmd.status()?;
    if !status.success() {
        return Err(format!("{:?} failed: {status}", cmd.get_program()).into());
    }
    Ok(())
}
fn version(raw: &str) -> Result<Version> {
    let v = Version::parse(raw.strip_prefix('v').unwrap_or(raw))?;
    if !v.pre.is_empty() || !v.build.is_empty() || v.major.max(v.minor).max(v.patch) > 65535 {
        return Err("Expected X.Y.Z with components in 0..65535".into());
    }
    Ok(v)
}
fn release_version() -> Result<Version> {
    let v = version(&env::var("RELEASE_VERSION")?)?;
    if v < base_version()? {
        return Err("Version below application baseline".into());
    }
    for tag in output(Command::new("git").args(["tag", "--list", "v*"]))?.lines() {
        if version(tag).is_ok_and(|old| old >= v) {
            return Err(format!("Version must exceed {tag}").into());
        }
    }
    Ok(v)
}
fn base_version() -> Result<Version> {
    let config: Value = serde_json::from_slice(&fs::read("src-tauri/tauri.conf.json")?)?;
    version(config["version"].as_str().ok_or("Missing version")?)
}
fn platforms(name: &str) -> Result<Vec<&'static Target>> {
    let selected: Vec<_> = TARGETS
        .iter()
        .filter(|p| name == "all" || p.name == name)
        .collect();
    if selected.is_empty() {
        return Err(format!("Unsupported platform: {name}").into());
    }
    Ok(selected)
}
fn host() -> Result<&'static Target> {
    let os = if cfg!(target_os = "macos") {
        "darwin"
    } else {
        env::consts::OS
    };
    TARGETS
        .iter()
        .find(|p| p.key == format!("{os}-{}", env::consts::ARCH))
        .ok_or_else(|| "Unsupported host".into())
}
fn build(name: &str, signed: bool) -> Result<()> {
    let t = host()?;
    if name != "native" && name != t.name {
        return Err(format!(
            "Use the {name} runner in GitHub Actions. This host builds {}.",
            t.name
        )
        .into());
    }
    let v = if signed {
        release_version()?
    } else {
        base_version()?
    };
    let config = json!({"version":v.to_string(),"bundle":{"createUpdaterArtifacts":signed}});
    let target = env::var_os("CARGO_TARGET_DIR")
        .map(PathBuf::from)
        .unwrap_or("src-tauri/target".into());
    let release = env::current_dir()?.join(target).join("release");
    let dir = release
        .join("bundle")
        .join(if t.bundle == "app" { "macos" } else { t.bundle });
    let mut cmd = Command::new("node");
    cmd.args([
        "node_modules/@tauri-apps/cli/tauri.js",
        "build",
        "--ci",
        "--bundles",
        t.bundle,
        "--config",
        &config.to_string(),
        "--",
        "--locked",
    ]);
    if t.bundle == "app" && env::var_os("APPLE_SIGNING_IDENTITY").is_none() {
        cmd.env("APPLE_SIGNING_IDENTITY", "-");
    }
    run(&mut cmd)?;
    let out = Path::new("release-out").join(t.name);
    fs::create_dir_all(&out)?;
    let file = t.asset(&v);
    let matches = |suffix: &str| -> Result<PathBuf> {
        let entries = fs::read_dir(&dir)?
            .map(|e| e.map(|entry| entry.path()))
            .collect::<std::io::Result<Vec<_>>>()?;
        let mut files = entries.iter().filter(|p| {
            let s = p.file_name().unwrap().to_string_lossy();
            s.ends_with(suffix) && (t.bundle == "app" || s.contains(&format!("_{v}_")))
        });
        let path = files
            .next()
            .ok_or_else(|| format!("No {suffix} in {}", dir.display()))?;
        if files.next().is_some() {
            return Err("Ambiguous bundle files".into());
        }
        Ok(path.clone())
    };
    if t.bundle == "app" && !signed {
        let app = matches(".app")?;
        run(Command::new("tar")
            .arg("-czf")
            .arg(out.join(&file))
            .arg("-C")
            .arg(&dir)
            .arg(app.file_name().unwrap()))?;
    } else {
        let src = matches(t.extension)?;
        fs::copy(&src, out.join(&file))?;
        if signed {
            let mut sig = src.into_os_string();
            sig.push(".sig");
            fs::copy(sig, out.join(format!("{file}.sig")))?;
        }
    }
    if t.bundle == "nsis" {
        fs::copy(
            release.join("midway_equipment.exe"),
            out.join(format!("MidwayEquipment-{v}-portable.exe")),
        )?;
    }
    println!("Built {}", out.join(file).display());
    Ok(())
}
fn flags(preview: bool) -> Vec<&'static str> {
    if preview {
        vec!["--prerelease", "--latest=false"]
    } else {
        vec!["--latest"]
    }
}
fn publish(name: &str, dry: bool) -> Result<()> {
    let v = release_version()?;
    let tag = format!("v{v}");
    let repo = env::var("GITHUB_REPOSITORY")?;
    let sha = env::var("GITHUB_SHA")?;
    let mut notes = env::var("NOTES").unwrap_or_default();
    let mut platforms_json = serde_json::Map::new();
    let mut files = Vec::new();
    for t in platforms(name)? {
        let dir = Path::new("release-out").join(t.name);
        let asset = t.asset(&v);
        let sig = dir.join(format!("{asset}.sig"));
        let signature = fs::read_to_string(&sig)?;
        if signature.trim().is_empty() {
            return Err("Missing updater signature".into());
        }
        platforms_json.insert(t.key.into(),json!({"signature":signature.trim(),"url":format!("https://github.com/{repo}/releases/download/{tag}/{asset}")}));
        files.extend([dir.join(asset), sig]);
        if t.bundle == "nsis" {
            files.push(dir.join(format!("MidwayEquipment-{v}-portable.exe")))
        }
    }
    for file in &files {
        if fs::metadata(file)?.len() == 0 {
            return Err(format!("Empty file: {}", file.display()).into());
        }
    }
    if !dry {
        let generated = output(Command::new("gh").args([
            "api",
            &format!("repos/{repo}/releases/generate-notes"),
            "-f",
            &format!("tag_name={tag}"),
            "-f",
            &format!("target_commitish={sha}"),
            "--jq",
            ".body",
        ]))?;
        notes = format!("{notes}\n\n{generated}").trim().into();
    }
    let manifest = PathBuf::from("release-out/latest.json");
    fs::write(
        &manifest,
        serde_json::to_vec_pretty(
            &json!({"version":v.to_string(),"notes":notes,"platforms":platforms_json}),
        )?,
    )?;
    files.push(manifest);
    fs::write("release-out/notes.md", notes)?;
    let mut gh = Command::new("gh");
    gh.args(["release", "create", &tag])
        .args(files)
        .args([
            "--repo",
            &repo,
            "--target",
            &sha,
            "--title",
            &format!("迷乱奇境装备合成图 {tag}"),
            "--notes-file",
            "release-out/notes.md",
        ])
        .args(flags(env::var("PREVIEW").as_deref() == Ok("true")));
    if dry {
        println!("{gh:?}");
        return Ok(());
    }
    run(&mut gh)
}
fn main() -> Result<()> {
    env::set_current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap())?;
    let args: Vec<_> = env::args().skip(1).collect();
    match args.as_slice(){
        [cmd] if cmd=="build"=>build("native",false),
        [cmd,target] if cmd=="build"||cmd=="sign"=>build(target,cmd=="sign"),
        [cmd,target] if cmd=="publish"||cmd=="dry-run"=>publish(target,cmd=="dry-run"),
        _=>Err("cargo xtask build [windows|linux|macos|macos-intel] | sign PLATFORM | dry-run PLATFORM | publish PLATFORM".into())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn release_args() {
        assert_eq!(flags(false), ["--latest"]);
        assert_eq!(flags(true), ["--prerelease", "--latest=false"]);
        assert_eq!(version("v2.0.0").unwrap(), version("2.0.0").unwrap());
        for invalid in ["2", "v2.0.0-rc", "1.0.0+meta", "1.0.65536"] {
            assert!(version(invalid).is_err())
        }
        assert_eq!(platforms("all").unwrap().len(), 4);
        assert!(platforms("unknown").is_err());
    }
}
