{
  description = "Mapguessr: dev shell (direnv: `use flake`)";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { nixpkgs, ... }:
    let
      forAllSystems =
        f:
        nixpkgs.lib.genAttrs [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" ] (
          system: f nixpkgs.legacyPackages.${system}
        );
    in
    {
      formatter = forAllSystems (pkgs: pkgs.nixfmt);

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = with pkgs; [
            nodejs_26
            pnpm_12
            pmtiles # cuts map files out of the Protomaps planet build (pnpm tiles)
          ];
          env = {
            # NixOS can't run the browsers Playwright downloads, so use the ones from Nix (Chromium only)
            PLAYWRIGHT_BROWSERS_PATH = "${pkgs.playwright-driver.browsers.override {
              withFirefox = false;
              withWebkit = false;
            }}";
            PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";
            PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";
          }
          // pkgs.lib.optionalAttrs pkgs.stdenv.isLinux {
            # Graphics drivers for that browser on other systems than NixOS (see playwright.config.ts)
            PLAYWRIGHT_MESA = "${pkgs.mesa}";
          };
        };
      });
    };
}
