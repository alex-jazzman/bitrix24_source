<?php
return [
    "controllers" => [
        "value" => [
            "defaultNamespace" => "\\Bitrix\\Lists\\Controller"
        ],
        "readonly" => true,
    ],
    "ui.uploader" => [
        "value" => [
            "allowUseControllers" => true,
        ],
        "readonly" => true,
    ],
    "ui.entity-selector" => [
        "value" => [
            "entities" => [
                [
                    "entityId" => "lists-elist-element",
                    "provider" => [
                        "moduleId" => "lists",
                        "className" => "\\Bitrix\\Lists\\Integration\\UI\\EntitySelector\\ElistElementProvider",
                    ],
                ],
            ],
        ],
        "readonly" => true,
    ],
];
