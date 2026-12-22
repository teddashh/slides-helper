# Local icon catalog

The catalog contains 6,870 generic icons from the Tabler outline, Tabler filled,
and Phosphor duotone collections bundled with the referenced
[PPT Master](https://github.com/hugohe3/ppt-master) project.
Brand-logo entries are excluded. SVG elements and attributes are allowlisted
when generating the catalog; external references and active content are rejected.

Tabler and Phosphor are MIT-licensed. The original notices are retained in
`tabler-LICENSE.txt` and `phosphor-LICENSE.txt`.

`icon-index.js` contains searchable metadata. `icon-data.js` is loaded only when
an icon is first drawn. Both work locally without a CDN or API key.

To rebuild from an inspected upstream checkout:

```sh
python3 core/assets/build-icon-catalog.py /path/to/ppt-master/skills/ppt-master/templates/icons
```
